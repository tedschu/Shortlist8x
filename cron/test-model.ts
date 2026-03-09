import OpenAI from 'openai';
import { prisma } from '../src/lib/prisma';

async function main() {
  const rawPrefs = await prisma.preferences.findFirst({ where: { user: { email: 'shortlist8x@gmail.com' } } });
  const resumes = await prisma.resume.findMany({ where: { userId: rawPrefs!.userId }, select: { extractedText: true } });
  await prisma.$disconnect();

  const resumeExcerpt = resumes.map(r => r.extractedText).join("\n\n").slice(0, 3000);
  const jobList = [
    "0: Account Executive, Platforms - Strategics","1: Account Executive, Product Sales (BaaS)","2: Account Executive, Product Sales, Billing","3: Account Executive, Product Sales, Optimized Checkout","4: AEO & GEO Marketing Manager","5: AMER Partner Marketing Lead","6: Android Engineer, Terminal Developer Productivity","7: Android Engineer, Terminal OS Platform","8: Backend Engineer, Developer Experience & Product Platform","9: Backend Engineer, Payments and Risk","10: Backend Engineer/API, Payments and Risk","11: Billing Solutions Architect","12: Brand Marketing Lead","13: BSA Officer, US","14: Business Value Consulting","15: Campaign Operations Manager","16: Company Strategy & Operations","17: Content Activation Lead","18: Credit Risk Program Manager, Risk Foundations","19: Credit Risk Strategist, Risk Foundations","20: Data Analyst","21: Deal Strategist","22: Design Engineer, Expansion","23: Design Engineer, Presence","24: Engineering Manager, Developer Productivity AI","25: Forward Deployed Engineer, Privy","26: Forward Deployed Engineer, Professional Services","27: Full Stack Engineer, Collaboration","28: Full Stack Engineer, Money as a Service","29: Global Strategic Alliances Lead, Accenture","30: Global Strategic Alliances Lead, Agentic Commerce and Retail Industry","31: Global Strategic Alliances Lead, Embedded Solutions","32: Global Strategic Alliances Lead, Insurance Industry","33: Growth Marketing Manager, Lifecycle","34: Hardware Solution Specialist","35: Head of Consumer Marketing, Link","36: Head of Performance & Talent Planning","37: Launch Solutions Architect","38: Machine Learning Engineer, Payments ML Accelerator","39: Manager, Billing Sales (Enterprise)","40: Manager, Quality Support Operations","41: Manager, Risk Operations Technical Programs","42: Manager, Sales Development","43: Manager, Strategic Supportability Operations","44: Market Intelligence Program Manager","45: Marketing Operations Program Manager","46: Paid Search Manager","47: Partner Development Manager, Ecosystem Product","48: Partner Development Manager, Ecosystem Product","49: Partner Development Manager, Global Networks","50: Partner Solutions Architect","51: Partner Solutions Architect - AWS","52: People Consultant","53: People Process Optimization Specialist","54: Producer, Breakout and Keynote","55: Product Designer","56: Product Lead, AI","57: Product Manager, AMER Cards","58: Product Manager, Banking as a Service","59: Product Manager, Card Costs and Settlement","60: Product Manager, Cards Pricing","61: Product Manager, Cards Vault","62: Product Manager, ML Foundations and GenAI","63: Product Manager, Payment Records Platform","64: Product Manager, Payments Intelligence","65: Product Manager, Payments Intelligence","66: Product Marketing Lead, Fraud and Risk","67: Product Marketing Lead, Terminal","68: Product Marketing Manager","69: Product Marketing Manager, Agentic Commerce","70: Product Marketing Manager, Radar","71: Product Marketing Manager, Stripe Billing","72: Product Marketing, Velocity (Mid-market & SMB) Segment","73: Product Strategy & Operations, Link","74: Product Support Specialist, Money Management","75: Program Manager, Alliances & Channels","76: Program Manager, Card Network Office (CNO)","77: Program Manager, Risk Ops Enablement","78: Proposal Lead","79: Renewals Specialist","80: Sales Development Representative","81: Senior Staff Product Designer, Agentic Commerce","82: Senior Staff Product Designer, Payments","83: Software Engineer, Bridge","84: Software Engineer, Product Security Data Platforms","85: Software Engineer, Secrets Infrastructure","86: Specialist Solutions Architect, Money Management","87: Specialist Solutions Architect, Payments","88: Specialist Solutions Architect, Payments (Terminal)","89: Staff Data Scientist","90: Staff Engineer, Experimental Projects","91: Staff Engineer, Usage Based Billing","92: Staff Product Designer","93: Staff Product Manager, Link Consumer Product","94: Staff Product Manager, Orchestration Lead","95: Staff Product Manager, Stripe Apps and Extensibility Platform","96: Strategic Programs Lead - User Communications, Advocacy & Escalations","97: Strategy & Analytics Manager, Technical Account Management","98: Strategy & Business Operations, Stripe Business Performance","99: Strategy & Operations Analyst, Customer Success","100: Strategy & Operations Business Partner","101: Strategy & Operations Program Manager, Risk Ops","102: Technical Account Manager","103: Technical Account Manager, Terminal","104: Technical Advisor","105: Technical Partner Manager - Banks","106: Technical Program Manager, Commerce Systems","107: Technical Program Manager, People Solutions","108: Technical Solutions Engineer","109: Transaction Fraud Strategy Analyst","110: US CCO & BSA Officer, Bridge","111: User Risk Strategist","112: User Risk Strategist, Deal Advisory","113: Vendor Operations Lead","114: Writer, Content Marketing"
  ].join("\n");

  const userMessage = `Candidate profile:\nLocations: Chicago\n\nResume:\n${resumeExcerpt}\n\nJob listings (115 total):\n${jobList}`;
  console.log("Input chars:", userMessage.length);

  const client = new OpenAI({
    apiKey: process.env.GEMINI_API_KEY,
    baseURL: "https://generativelanguage.googleapis.com/v1beta/openai/",
    defaultHeaders: { "x-goog-api-key": process.env.GEMINI_API_KEY ?? "" },
  });

  for (const max_tokens of [2048, 8192]) {
    const response = await client.chat.completions.create({
      model: "gemini-3-flash-preview",
      temperature: 0,
      max_tokens,
      messages: [
        { role: "system", content: "Return ONLY a JSON array of up to 50 indices. No prose." },
        { role: "user", content: userMessage },
      ],
    });
    console.log(`max_tokens=${max_tokens} → finish_reason=${response.choices[0]?.finish_reason}, output_len=${response.choices[0]?.message?.content?.length}, raw=${response.choices[0]?.message?.content}`);
  }
}

main().catch(console.error);
