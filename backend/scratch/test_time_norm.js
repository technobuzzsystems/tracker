const normalizeTimeString = (value) => {
  if (value === null || value === undefined) return null;

  if (value instanceof Date) {
    if (isNaN(value.getTime())) return null;
    const hh = String(value.getHours()).padStart(2, '0');
    const mm = String(value.getMinutes()).padStart(2, '0');
    const ss = String(value.getSeconds()).padStart(2, '0');
    return `${hh}:${mm}:${ss}`;
  }

  const rawStr = String(value).trim();

  if (typeof value === 'number' || (/^\d*(\.\d+)?$/.test(rawStr) && !rawStr.includes(':'))) {
    const num = Number(value);
    if (!isNaN(num) && num >= 0 && num < 1) {
      const totalSeconds = Math.round(num * 86400);
      const hours = Math.floor(totalSeconds / 3600) % 24;
      const minutes = Math.floor((totalSeconds % 3600) / 60);
      const seconds = totalSeconds % 60;
      return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
    }
  }

  let str = rawStr;
  if (!str) return null;

  if (str.includes('T') || str.includes(' ')) {
    const timePart = str.split(/[T ]/).pop().trim();
    if (timePart.includes(':')) {
      str = timePart.split('.')[0];
    }
  }

  let isPm = false;
  let isAm = false;
  if (/am/i.test(str)) {
    isAm = true;
    str = str.replace(/am/i, '').trim();
  } else if (/pm/i.test(str)) {
    isPm = true;
    str = str.replace(/pm/i, '').trim();
  }

  const parts = str.split(':');
  if (parts.length >= 2 && parts.length <= 3) {
    let h = parseInt(parts[0], 10);
    let m = parseInt(parts[1], 10);
    let s = parts.length === 3 ? parseInt(parts[2], 10) : 0;

    if (isNaN(h) || isNaN(m) || isNaN(s)) return null;

    if (isPm && h < 12) h += 12;
    if (isAm && h === 12) h = 0;

    if (h >= 0 && h < 24 && m >= 0 && m < 60 && s >= 0 && s < 60) {
      return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
    }
  }

  return null;
};

const testCases = [
  '0.6666666666666666',
  0.6666666666666666,
  0.375,
  '0.375',
  '16:00:00',
  ' 16:00:00 ',
  '9:00:00',
  '9:00',
  '4:00 PM',
  '04:00:00 PM',
  '12:00:00 AM',
  '12:30:00 PM'
];

testCases.forEach(tc => {
  console.log(JSON.stringify(tc), '=>', normalizeTimeString(tc));
});
