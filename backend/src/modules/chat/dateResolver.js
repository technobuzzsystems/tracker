/**
 * Centralized, Authoritative Date & Period Resolution Engine.
 *
 * Rules:
 * 1. Single source of truth for all date/period extractions across chatbot.
 * 2. Uses live system/application date (baseDate) dynamically.
 * 3. Bare month ("August", "September") -> resolves to that month in current application year (baseDate.getFullYear()).
 * 4. Explicit year ("August 2025", "August 2024") -> preserves exact requested year.
 * 5. Relative phrases ("last month", "this month", "last year") -> relative to baseDate.
 * 6. Never hardcodes year or silently substitutes historical years.
 */

function resolveRequestedPeriod(text, baseDate = new Date()) {
  if (!text || typeof text !== 'string') {
    const currentYear = baseDate.getFullYear();
    const currentMonth = baseDate.getMonth() + 1;
    return { month: currentMonth, year: currentYear, periodName: `Current Period` };
  }

  const norm = text.toLowerCase().replace(/[?,!.]/g, '').trim();
  const currentYear = baseDate.getFullYear();
  const currentMonth = baseDate.getMonth() + 1; // 1-indexed

  // 1. "last month" / "previous month" / "past month"
  if (/last\s+month|previous\s+month|past\s+month/i.test(norm)) {
    let m = currentMonth - 1;
    let y = currentYear;
    if (m === 0) {
      m = 12;
      y = currentYear - 1;
    }
    const monthName = new Date(y, m - 1, 1).toLocaleString('default', { month: 'long' });
    return { month: m, year: y, periodName: `${monthName.toUpperCase()} ${y}`, isRelative: true };
  }

  // 2. "this month" / "current month"
  if (/this\s+month|current\s+month/i.test(norm)) {
    const monthName = new Date(currentYear, currentMonth - 1, 1).toLocaleString('default', { month: 'long' });
    return { month: currentMonth, year: currentYear, periodName: `${monthName.toUpperCase()} ${currentYear}`, isRelative: true };
  }

  // 3. "last year" / "previous year"
  if (/last\s+year|previous\s+year/i.test(norm)) {
    return { month: null, year: currentYear - 1, periodName: `${currentYear - 1}`, isRelative: true };
  }

  // 4. "this year" / "current year"
  if (/this\s+year|current\s+year/i.test(norm)) {
    return { month: null, year: currentYear, periodName: `${currentYear}`, isRelative: true };
  }

  // 5. Month Name Matching (with optional explicit 4-digit year)
  const monthMap = {
    january: 1, jan: 1,
    february: 2, feb: 2,
    march: 3, mar: 3,
    april: 4, apr: 4,
    may: 5,
    june: 6, jun: 6,
    july: 7, jul: 7,
    august: 8, aug: 8,
    september: 9, sep: 9, sept: 9,
    october: 10, oct: 10,
    november: 11, nov: 11,
    december: 12, dec: 12
  };

  for (const [mName, mNum] of Object.entries(monthMap)) {
    const reg = new RegExp(`\\b${mName}\\b(?:\\s+(\\d{4}))?`, 'i');
    const match = norm.match(reg);
    if (match) {
      // If explicit 4-digit year is provided, use it. Otherwise, use currentYear.
      const mYear = match[1] ? parseInt(match[1], 10) : currentYear;
      const fullMonthName = new Date(mYear, mNum - 1, 1).toLocaleString('default', { month: 'long' });
      return {
        month: mNum,
        year: mYear,
        periodName: `${fullMonthName.toUpperCase()} ${mYear}`,
        hasExplicitYear: Boolean(match[1])
      };
    }
  }

  // 6. Standalone 4-digit Year Matching (e.g. "payrolls of 2026")
  const yearMatch = norm.match(/\b(20\d{2})\b/);
  if (yearMatch) {
    const y = parseInt(yearMatch[1], 10);
    return { month: null, year: y, periodName: `${y}`, hasExplicitYear: true };
  }

  // Default Fallback to Current Month & Year
  return { month: currentMonth, year: currentYear, periodName: `${currentYear}`, isDefault: true };
}

module.exports = {
  resolveRequestedPeriod
};
