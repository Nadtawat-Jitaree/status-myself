/**
 * ระบบ Rank นักผจญภัย (Adventurer Guild Rank System)
 * คำนวณจากแต้มคะแนนรวมของทักษะทั้งหมด (Total Skill Points)
 */

export type AdventurerRankCode = "F" | "E" | "C" | "B" | "A" | "S" | "SS" | "SSS";

export interface AdventurerRank {
  rank: AdventurerRankCode;
  titleTh: string;
  titleEn: string;
  flavorText: string;
  minPoints: number;
  maxPoints: number; // -1 = ไม่จำกัด
  emblem: string;
  // Tailwind styling classes
  gradient: string;
  borderGlow: string;
  badgeBg: string;
  textColor: string;
  barGradient: string;
  auraBg: string;
}

export const ADVENTURER_RANKS: AdventurerRank[] = [
  {
    rank: "F",
    titleTh: "ทหารเกณฑ์ฝึกหัด",
    titleEn: "ROOKIE SQUIRE",
    flavorText: "ก้าวแรกออกจากค่ายฝึก... เส้นทางแห่งตำนานเพิ่งจะเปิดฉากขึ้น",
    minPoints: 0,
    maxPoints: 999,
    emblem: "🗡️",
    gradient: "from-slate-500 via-zinc-500 to-slate-600",
    borderGlow: "border-slate-400/40 dark:border-slate-600/50",
    badgeBg: "bg-slate-500/15 text-slate-700 dark:text-slate-300",
    textColor: "text-slate-600 dark:text-slate-300",
    barGradient: "from-slate-400 to-zinc-500",
    auraBg: "from-slate-500/10 via-transparent to-zinc-500/5",
  },
  {
    rank: "E",
    titleTh: "อัศวินลาดตระเวน",
    titleEn: "IRON VANGUARD",
    flavorText: "ดาบเหล็กกล้าและโล่แห่งความมุ่งมั่น พร้อมออกลาดตระเวนสู่สมรภูมิแรก",
    minPoints: 1000,
    maxPoints: 2999,
    emblem: "🌿",
    gradient: "from-emerald-500 via-teal-500 to-green-600",
    borderGlow: "border-emerald-500/40 dark:border-emerald-500/40",
    badgeBg: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
    textColor: "text-emerald-600 dark:text-emerald-400",
    barGradient: "from-emerald-400 to-teal-500",
    auraBg: "from-emerald-500/15 via-transparent to-teal-500/5",
  },
  {
    rank: "C",
    titleTh: "กองพันแนวหน้า",
    titleEn: "SILVER SENTINEL",
    flavorText: "ผู้ยืนหยัดในแนวหน้าแห่งกองพัน ชื่อเสียงเริ่มเป็นที่กล่าวขานในสมาคม",
    minPoints: 3000,
    maxPoints: 5999,
    emblem: "💠",
    gradient: "from-sky-500 via-blue-500 to-indigo-600",
    borderGlow: "border-sky-500/45 dark:border-sky-400/40",
    badgeBg: "bg-sky-500/15 text-sky-700 dark:text-sky-300",
    textColor: "text-sky-600 dark:text-sky-400",
    barGradient: "from-sky-400 via-blue-500 to-indigo-500",
    auraBg: "from-sky-500/15 via-transparent to-blue-500/5",
  },
  {
    rank: "B",
    titleTh: "อัศวินระดับตำนาน",
    titleEn: "HIGH PALADIN",
    flavorText: "ออร่าแห่งศักดิ์สิทธิ์แผ่ซ่าน... พลังระดับอัศวินที่ศัตรูไม่อาจประมาท",
    minPoints: 6000,
    maxPoints: 9999,
    emblem: "🔮",
    gradient: "from-violet-500 via-purple-600 to-fuchsia-600",
    borderGlow: "border-violet-500/50 dark:border-violet-400/45",
    badgeBg: "bg-violet-500/15 text-violet-700 dark:text-violet-300",
    textColor: "text-violet-600 dark:text-violet-400",
    barGradient: "from-violet-400 via-purple-500 to-fuchsia-500",
    auraBg: "from-violet-500/15 via-purple-500/5 to-fuchsia-500/10",
  },
  {
    rank: "A",
    titleTh: "ยมทูตสีชาด",
    titleEn: "CRIMSON REAPER",
    flavorText: "ผู้พิชิตดันเจี้ยนระดับสูงเพียงลำพัง ประกายสีชาดที่ใครเห็นก็ต้องหวั่นเกรง",
    minPoints: 10000,
    maxPoints: 49999,
    emblem: "⚔️",
    gradient: "from-amber-500 via-orange-500 to-red-500",
    borderGlow: "border-amber-500/55 dark:border-amber-400/50",
    badgeBg: "bg-amber-500/15 text-amber-700 dark:text-amber-300",
    textColor: "text-amber-600 dark:text-amber-400",
    barGradient: "from-amber-400 via-orange-500 to-red-500",
    auraBg: "from-amber-500/15 via-orange-500/5 to-red-500/10",
  },
  {
    rank: "S",
    titleTh: "ราชันย์ไร้พ่าย",
    titleEn: "CRIMSON SOVEREIGN",
    flavorText: "ตัวตนระดับหายนะที่แม้แต่กิลด์ใหญ่ยังต้องก้มหัว... นี่แหละพลังที่แท้จริง!",
    minPoints: 50000,
    maxPoints: 99999,
    emblem: "🔥",
    gradient: "from-rose-500 via-red-600 to-amber-500",
    borderGlow: "border-rose-500/60 dark:border-rose-400/55",
    badgeBg: "bg-rose-500/15 text-rose-700 dark:text-rose-300",
    textColor: "text-rose-600 dark:text-rose-400",
    barGradient: "from-rose-500 via-red-500 to-amber-500",
    auraBg: "from-rose-500/20 via-red-500/5 to-amber-500/10",
  },
  {
    rank: "SS",
    titleTh: "จักรพรรดิเงา",
    titleEn: "SHADOW MONARCH",
    flavorText: "จงตื่นขึ้น... ผู้ยืนเหนือจุดสูงสุดของเหล่ามนุษย์และควบคุมความมืดมิด",
    minPoints: 100000,
    maxPoints: 999999,
    emblem: "👑",
    gradient: "from-indigo-600 via-fuchsia-600 to-cyan-500",
    borderGlow: "border-fuchsia-500/65 dark:border-fuchsia-400/60",
    badgeBg: "bg-fuchsia-500/15 text-fuchsia-700 dark:text-fuchsia-300",
    textColor: "text-fuchsia-600 dark:text-fuchsia-400",
    barGradient: "from-indigo-500 via-fuchsia-500 to-cyan-400",
    auraBg: "from-indigo-500/20 via-fuchsia-500/10 to-cyan-500/10",
  },
  {
    rank: "SSS",
    titleTh: "เทพเจ้าจุติ",
    titleEn: "TRANSCENDENT GOD",
    flavorText: "ตำนานที่มีชีวิต... ผู้ก้าวข้ามขีดจำกัดของโลกและเขียนกฎเกณฑ์ขึ้นใหม่!",
    minPoints: 1000000,
    maxPoints: -1,
    emblem: "🌌",
    gradient: "from-yellow-400 via-amber-500 to-rose-500",
    borderGlow: "border-yellow-400/75 dark:border-yellow-300/65",
    badgeBg: "bg-yellow-500/20 text-yellow-700 dark:text-yellow-300",
    textColor: "text-amber-600 dark:text-yellow-300",
    barGradient: "from-yellow-300 via-amber-400 to-rose-500",
    auraBg: "from-yellow-400/20 via-amber-500/10 to-rose-500/15",
  },
];

export function getAdventurerRank(totalPoints: number): AdventurerRank {
  let current = ADVENTURER_RANKS[0];
  for (const rank of ADVENTURER_RANKS) {
    if (totalPoints >= rank.minPoints) {
      current = rank;
    }
  }
  return current;
}

export function getNextAdventurerRank(totalPoints: number): AdventurerRank | null {
  const current = getAdventurerRank(totalPoints);
  const idx = ADVENTURER_RANKS.findIndex((r) => r.rank === current.rank);
  if (idx === -1 || idx === ADVENTURER_RANKS.length - 1) return null;
  return ADVENTURER_RANKS[idx + 1];
}

export function getAdventurerRankProgress(totalPoints: number): number {
  const current = getAdventurerRank(totalPoints);
  if (current.maxPoints === -1) return 100;
  const span = current.maxPoints - current.minPoints + 1;
  const earned = Math.max(0, totalPoints - current.minPoints);
  return Math.min(100, Math.round((earned / span) * 100));
}

export function getPointsToNextRank(totalPoints: number): number | null {
  const next = getNextAdventurerRank(totalPoints);
  if (!next) return null;
  return Math.max(0, next.minPoints - totalPoints);
}
