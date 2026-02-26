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
