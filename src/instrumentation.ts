export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { schedule } = await import("node-cron");
    const { prisma } = await import("@/lib/prisma");

    schedule("* * * * *", async () => {
      try {
        const now = new Date();
        if (now.getMinutes() !== 0) return;

        const dow = now.getDay(); // 0=Sun, 6=Sat
        const currentHour = now.getHours();

        // Find all users with scheduling enabled whose schedule hour matches now
        const enabledPrefs = await prisma.preferences.findMany({
          where: { scheduleEnabled: true, scheduleHour: currentHour },
          include: { user: { select: { id: true, email: true, isAdmin: true } } },
        });

        // ── Daily onboarding reminders (10 AM UTC) ────────────────────────
        if (currentHour === 10) {
          const fortyEightHoursAgo = new Date(now);
          fortyEightHoursAgo.setDate(fortyEightHoursAgo.getDate() - 2);
          const seventyTwoHoursAgo = new Date(now);
          seventyTwoHoursAgo.setDate(seventyTwoHoursAgo.getDate() - 3);

          // Users who signed up 48–72 hours ago and haven't been sent a reminder yet
          const reminderCandidates = await prisma.user.findMany({
            where: {
              createdAt: { gte: seventyTwoHoursAgo, lt: fortyEightHoursAgo },
              reminderSentAt: null,
            },
            include: {
              preferences: { select: { targetRoles: true } },
              _count: { select: { companies: true } },
            },
          });

          if (reminderCandidates.length > 0) {
            const { sendVerificationReminderEmail } = await import("@/lib/email/sendVerificationReminderEmail");
            const { sendSetupReminderEmail } = await import("@/lib/email/sendSetupReminderEmail");
            const crypto = await import("crypto");

            for (const user of reminderCandidates) {
              try {
                if (!user.emailVerified) {
                  // Segment A: hasn't verified — issue a fresh token and resend
                  const token = crypto.randomBytes(32).toString("hex");
                  const expiry = new Date(now.getTime() + 24 * 60 * 60 * 1000);
                  await prisma.user.update({
                    where: { id: user.id },
                    data: {
                      emailVerificationToken: token,
                      emailVerificationExpiry: expiry,
                      reminderSentAt: now,
                    },
                  });
                  await sendVerificationReminderEmail(user.email, token);
                  console.log(`[scheduler] Verification reminder sent to ${user.email}`);
                } else {
                  // Segment B: verified but setup incomplete (no target roles or no companies)
                  const hasRoles = (() => {
                    try { return JSON.parse(user.preferences?.targetRoles ?? "[]").length > 0; }
                    catch { return false; }
                  })();
                  const hasCompanies = user._count.companies > 0;
                  if (!hasRoles || !hasCompanies) {
                    await prisma.user.update({
                      where: { id: user.id },
                      data: { reminderSentAt: now },
                    });
                    await sendSetupReminderEmail(user.email, user.name ?? null);
                    console.log(`[scheduler] Setup reminder sent to ${user.email}`);
                  } else {
                    // Setup is actually complete — just mark so we don't re-check
                    await prisma.user.update({
                      where: { id: user.id },
                      data: { reminderSentAt: now },
                    });
                  }
                }
              } catch (err) {
                console.error(`[scheduler] Reminder error for ${user.email}:`, err);
              }
            }
          }
        }

        // ── Daily scraper health agent (8 AM UTC) ─────────────────────────
        // Phases 1+2+3 on newly-flagged companies only (healthAgentCheckedAt IS NULL)
        if (currentHour === 8) {
          try {
            const { runScraperHealthAgent } = await import("@/lib/agents/scraperHealthAgent");
            const { sendHealthAlertEmail } = await import("@/lib/email/sendHealthAlertEmail");
            const report = await runScraperHealthAgent("daily");
            if (report.companies.length > 0) {
              await sendHealthAlertEmail(report);
            }
          } catch (err) {
            console.error("[scheduler] Health agent error:", err);
          }
        }

        // ── Monthly scraper health sweep (1st of month, 6 AM UTC) ─────────
        // Phases 1+2 on all flagged companies — catches URLs that may have
        // working ATS boards since their last Gemini check.
        if (now.getDate() === 1 && currentHour === 6) {
          try {
            const { runScraperHealthAgent } = await import("@/lib/agents/scraperHealthAgent");
            const { sendHealthAlertEmail } = await import("@/lib/email/sendHealthAlertEmail");
            const report = await runScraperHealthAgent("monthly");
            if (report.companies.length > 0) {
              await sendHealthAlertEmail(report);
            }
          } catch (err) {
            console.error("[scheduler] Monthly health sweep error:", err);
          }
        }

        // ── Weekly insights refresh (Monday at 1 AM UTC) ───────────────────
        if (dow === 1 && currentHour === 1) {
          const sevenDaysAgo = new Date(now);
          sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);

          // Refresh only if: rated something in last 7 days AND last refresh was >7 days ago (or never)
          const needsRefresh = await prisma.preferences.findMany({
            where: {
              lastRatingAt: { gte: sevenDaysAgo },
              OR: [
                { insightsRefreshedAt: null },
                { insightsRefreshedAt: { lt: sevenDaysAgo } },
              ],
            },
            include: { user: { select: { email: true } } },
          });

          if (needsRefresh.length > 0) {
            const { generateInsights } = await import("@/lib/pipeline/generateInsights");
            for (const pref of needsRefresh) {
              try {
                await generateInsights(pref.userId);
                console.log(`[scheduler] Insights refreshed for ${pref.user.email}`);
              } catch (err) {
                console.error(`[scheduler] Insights error for ${pref.user.email}:`, err);
              }
            }
          }
        }

        if (enabledPrefs.length === 0) return;

        const { runPipeline } = await import("@/lib/pipeline/runPipeline");

        for (const prefs of enabledPrefs) {
          // Check cadence
          if (prefs.scheduleCadence === "daily_weekdays" && (dow === 0 || dow === 6)) continue;
          if (prefs.scheduleCadence === "weekly" && dow !== 1) continue;

          const userId = prefs.user.id;
          const userEmail = prefs.user.email;

          // Don't double-run within the same hour window for this user
          const windowStart = new Date(now);
          windowStart.setMinutes(0, 0, 0);
          const alreadyRan = await prisma.digest.findFirst({
            where: { userId, ranAt: { gte: windowStart } },
          });
          if (alreadyRan) continue;

          // Enforce daily limit (2 per UTC calendar day) for non-admin users
          if (!prefs.user.isAdmin) {
            const todayStart = new Date(now);
            todayStart.setUTCHours(0, 0, 0, 0);
            const todayCount = await prisma.digest.count({
              where: { userId, ranAt: { gte: todayStart } },
            });
            if (todayCount >= 2) {
              console.log(`[scheduler] Daily limit reached for ${userEmail}, skipping.`);
              continue;
            }
          }

          console.log(`[scheduler] Running scheduled pipeline for ${userEmail}...`);
          try {
            const result = await runPipeline(userId, userEmail);
            console.log(
              `[scheduler] Done for ${userEmail}. Scraped: ${result.scraped}, Scored: ${result.scored}, Email: ${result.emailSent ? "sent" : result.emailError ?? "not sent"}`
            );
          } catch (err) {
            console.error(`[scheduler] Pipeline error for ${userEmail}:`, err);
          }
        }
      } catch (err) {
        console.error("[scheduler] Error:", err);
      }
    });

    console.log("[scheduler] Initialized — checking schedule every minute.");
  }
}
