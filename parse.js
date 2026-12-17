// Разбор фразы вида «Отправить замечания по ОВ до пятницы в 17:00 срочно»
// на название задачи, дату, время и важность. Работает без интернета.
(function (root) {
  const L = '[^\\p{L}\\d]';

  // слово целиком: перед ним начало строки или не буква, после — не буква
  function rx(body, flags) {
    return new RegExp('(^|' + L + ')(?:' + body + ')(?![\\p{L}\\d])', (flags || '') + 'iu');
  }
  function rxEnd(body) {
    return new RegExp('(^|' + L + ')(?:' + body + ')(?=\\s*[.,!?]*\\s*$)', 'iu');
  }

  // --- числа словами → цифры ---
  const CARD = {
    'два': 2, 'две': 2, 'три': 3, 'четыре': 4, 'пять': 5, 'шесть': 6, 'семь': 7, 'восемь': 8, 'девять': 9,
    'десять': 10, 'одиннадцать': 11, 'двенадцать': 12, 'тринадцать': 13, 'четырнадцать': 14, 'пятнадцать': 15,
    'шестнадцать': 16, 'семнадцать': 17, 'восемнадцать': 18, 'девятнадцать': 19, 'двадцать': 20,
    'тридцать': 30, 'сорок': 40, 'пятьдесят': 50
  };
  const UNIT = { 'один': 1, 'одна': 1, 'одну': 1, 'два': 2, 'две': 2, 'три': 3, 'четыре': 4, 'пять': 5,
                 'шесть': 6, 'семь': 7, 'восемь': 8, 'девять': 9 };
  const ORD_STEM = [
    ['перв', 1], ['втор', 2], ['трет', 3], ['четв[её]рт', 4], ['пят', 5], ['шест', 6], ['седьм', 7],
    ['восьм', 8], ['девят', 9], ['десят', 10], ['одиннадцат', 11], ['двенадцат', 12], ['тринадцат', 13],
    ['четырнадцат', 14], ['пятнадцат', 15], ['шестнадцат', 16], ['семнадцат', 17], ['восемнадцат', 18],
    ['девятнадцат', 19], ['двадцат', 20], ['тридцат', 30]
  ];
  const ORD_END = '(?:ого|ому|ом|ое|ой|ую|ье|ьего|ьему|ьем|ья|ий|ый|ая)';
  const ordRe = '(' + ORD_STEM.map(s => s[0]).join('|') + ')' + ORD_END;
  function ordVal(w) {
    w = w.toLowerCase().replace(/ё/g, 'е');
    for (const [stem, v] of ORD_STEM) if (new RegExp('^' + stem.replace('[её]', 'е')).test(w)) return v;
    return null;
  }
  function wordsToDigits(s) {
    const g = (body, fn) => { s = s.replace(rx(body, 'g'), (m, pre, ...a) => pre + fn(...a)); };
    g('(двадцать|тридцать)\\s+' + ordRe, (t, o) => CARD[t.toLowerCase()] + ordVal(o));
    g(ordRe, o => ordVal(o));
    g('(двадцать|тридцать|сорок|пятьдесят)\\s+(' + Object.keys(UNIT).join('|') + ')',
      (t, u) => CARD[t.toLowerCase()] + UNIT[u.toLowerCase()]);
    g('(' + Object.keys(CARD).join('|') + ')', w => CARD[w.toLowerCase()]);
    return s;
  }

  // --- даты ---
  const pad = n => String(n).padStart(2, '0');
  const iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const MONTH = { 'янв': 0, 'фев': 1, 'мар': 2, 'апр': 3, 'ма': 4, 'июн': 5, 'июл': 6, 'авг': 7,
                  'сен': 8, 'окт': 9, 'ноя': 10, 'дек': 11 };
  function monthIdx(w) {
    w = w.toLowerCase();
    for (const k in MONTH) if (w.startsWith(k)) return MONTH[k];
    return null;
  }
  const WD = [['воскресен', 0], ['понедельник', 1], ['вторник', 2], ['сред', 3], ['четверг', 4], ['пятниц', 5], ['суббот', 6]];

  function parseVoice(text, now) {
    now = now ? new Date(now) : new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const plus = n => { const d = new Date(today); d.setDate(d.getDate() + n); return d; };

    let orig = wordsToDigits(String(text || '').trim());
    let norm = orig.toLowerCase().replace(/ё/g, 'е');
    const res = { title: '', due: '', time: '', priority: '', matched: false };

    function cut(a, b) {
      const sp = ' '.repeat(b - a);
      orig = orig.slice(0, a) + sp + orig.slice(b);
      norm = norm.slice(0, a) + sp + norm.slice(b);
    }
    // ищет шаблон; fn получает группы и возвращает false, если совпадение не подходит
    function take(re, fn) {
      const m = re.exec(norm);
      if (!m) return false;
      if (fn(m.slice(2)) === false) return false;
      cut(m.index + m[1].length, m.index + m[0].length);
      res.matched = true;
      return true;
    }
    const setDate = d => { res.due = iso(d); };
    function setTime(h, mi, part) {
      h = +h; mi = +(mi || 0);
      if (part === 'дня' || part === 'вечера') { if (h < 12) h += 12; }
      else if (part === 'ночи') { if (h === 12) h = 0; }
      else if (part === 'утра') { if (h === 12) h = 0; }
      if (h > 23 || mi > 59) return false;
      res.time = `${pad(h)}:${pad(mi)}`;
    }

    // служебное начало фразы
    take(new RegExp('^()\\s*(?:пожалуйста\\s+)?(?:(?:добав(?:ь|ить)|запиши|записать|создай|создать)\\s+)?(?:(?:новую\\s+|новая\\s+)?задач[ауи]\\s*[:,-]?|напомни(?:те)?(?:\\s+мне)?(?:\\s+(?:что|о\\s+том\\s+что))?)', 'iu'), () => {});
    res.matched = false;

    // важность
    if (!take(rx('не\\s+срочно|не\\s+важно|неважно|несрочно|низк\\S*\\s+(?:важност\\S*|приоритет\\S*)|с\\s+низким\\s+приоритетом'), () => { res.priority = 'low'; }))
      take(rx('(?:это\\s+)?(?:очень\\s+)?(?:срочно|срочная|срочное|срочный|важно|важная|важное|важный)|высок\\S*\\s+(?:важност\\S*|приоритет\\S*)|с\\s+высоким\\s+приоритетом'), () => { res.priority = 'high'; });

    // через N часов / минут
    take(rx('через\\s+(?:(\\d+)\\s+)?(час|часа|часов|полчаса|минут|минуты|минуту)'), ([n, u]) => {
      if (/^мин/.test(u) && !n) return false;
      const mins = u === 'полчаса' ? 30 : /^мин/.test(u) ? +n : (+n || 1) * 60;
      const d = new Date(now.getTime() + mins * 60000);
      setDate(new Date(d.getFullYear(), d.getMonth(), d.getDate()));
      res.time = `${pad(d.getHours())}:${pad(d.getMinutes())}`;
    });

    // через N дней / недель / месяцев
    take(rx('(?:через|спустя)\\s+(?:(\\d+|пару|пар[уы])\\s+)?(день|дня|дней|сутки|суток|неделю|недели|недель|месяц|месяца|месяцев)'), ([n, u]) => {
      n = /^пар/.test(n || '') ? 2 : (+n || 1);
      if (/^мес/.test(u)) { const d = new Date(today); d.setMonth(d.getMonth() + n); setDate(d); }
      else setDate(plus(/^нед/.test(u) ? n * 7 : n));
    });

    if (!res.due) {
      take(rx('(?:(?:на|до|к)\\s+)?послезавтра'), () => setDate(plus(2))) ||
      take(rx('(?:(?:на|до|к)\\s+)?(?:завтра(?:шний\\s+день)?)'), () => setDate(plus(1))) ||
      take(rx('(?:(?:на|до|к)\\s+)?сегодня|(?:до|к)\\s+концу?\\s+дня'), () => setDate(today)) ||
      take(rx('(?:до|к|в)\\s+конц[уае]\\s+(?:этой\\s+)?недели'), () => {
        const i = (today.getDay() + 6) % 7; setDate(plus(i <= 4 ? 4 - i : 6 - i));
      }) ||
      take(rx('(?:до|к|в)\\s+конц[уае]\\s+(?:этого\\s+)?месяца'), () => setDate(new Date(today.getFullYear(), today.getMonth() + 1, 0))) ||
      take(rx('на\\s+следующей\\s+неделе'), () => setDate(plus(((8 - today.getDay()) % 7) || 7))) ||
      take(rx('(?:(?:на|к|до|в|по)\\s+)?(\\d{1,2})(?:-?(?:го|е|ое))?\\s+(январ\\S*|феврал\\S*|март\\S*|апрел\\S*|ма[йя]|июн\\S*|июл\\S*|август\\S*|сентябр\\S*|октябр\\S*|ноябр\\S*|декабр\\S*)(?:\\s+(\\d{4})(?:\\s*(?:год\\S*|г\\.?))?)?'), ([d, mo, y]) => {
        const m = monthIdx(mo); d = +d;
        if (m === null || d < 1 || d > 31) return false;
        let dt = new Date(y ? +y : today.getFullYear(), m, d);
        if (!y && dt < today) dt = new Date(today.getFullYear() + 1, m, d);
        setDate(dt);
      }) ||
      take(rx('(?:(?:на|к|до|в|по)\\s+)?(\\d{1,2})[./](\\d{1,2})(?:[./](\\d{2,4}))?'), ([d, m, y]) => {
        d = +d; m = +m - 1;
        if (m < 0 || m > 11 || d < 1 || d > 31) return false;
        let yy = y ? (+y < 100 ? 2000 + +y : +y) : today.getFullYear();
        let dt = new Date(yy, m, d);
        if (!y && dt < today) dt = new Date(yy + 1, m, d);
        setDate(dt);
      }) ||
      take(rx('(?:(?:к|до|на)\\s+)?(\\d{1,2})(?:-?(?:го|е|ое))?\\s+(?:числа|числу|число)'), ([d]) => {
        d = +d; if (d < 1 || d > 31) return false;
        let dt = new Date(today.getFullYear(), today.getMonth(), d);
        if (dt < today) dt = new Date(today.getFullYear(), today.getMonth() + 1, d);
        setDate(dt);
      }) ||
      take(rx('(?:(?:в|во|к|до|на)\\s+)?(?:(эт\\S+|следующ\\S+|ближайш\\S+)\\s+)?(понедельник\\S*|вторник\\S*|сред[уаы]|четверг\\S*|пятниц\\S*|суббот\\S*|воскресень\\S*)'), ([mod, w]) => {
        const target = WD.find(([s]) => w.startsWith(s))[1];
        if (mod && mod.startsWith('следующ')) {
          const nextMon = ((8 - today.getDay()) % 7) || 7;
          setDate(plus(nextMon + (target + 6) % 7));
        } else {
          setDate(plus((target - today.getDay() + 7) % 7));
        }
      });
    }

    // время
    const PART = '(?:\\s+(утра|дня|вечера|ночи))?';
    take(rx('(?:(?:в|к|до|на|около)\\s+)?полдень'), () => { res.time = '12:00'; }) ||
    take(rx('(?:(?:в|к|до|около)\\s+)час\\s+(дня|ночи)'), ([p]) => { res.time = p === 'дня' ? '13:00' : '01:00'; }) ||
    take(rx('(?:(?:в|к|до|на|около)\\s+)?(\\d{1,2})[:.](\\d{2})' + PART), ([h, m, p]) => setTime(h, m, p)) ||
    take(rx('(?:(?:в|к|до|на|около)\\s+)?(\\d{1,2})\\s*час\\S*(?:\\s*(\\d{1,2})\\s*минут\\S*)?' + PART), ([h, m, p]) => setTime(h, m, p)) ||
    take(rx('(?:в|к|до|около)\\s+(\\d{1,2})(?:\\s+(\\d{2}))?\\s+(утра|дня|вечера|ночи)'), ([h, m, p]) => setTime(h, m, p)) ||
    take(rxEnd('(?:в|к|до|около)\\s+(\\d{1,2})(?:\\s+(\\d{2}))?'), ([h, m]) => setTime(h, m)) ||
    take(rx('(?:с\\s+)?утр(?:ом|а)'), () => { res.time = '09:00'; }) ||
    take(rx('после\\s+обеда'), () => { res.time = '14:00'; }) ||
    take(rx('дн[её]м'), () => { res.time = '13:00'; }) ||
    take(rx('вечером'), () => { res.time = '18:00'; });

    // только время без даты: сегодня, а если время уже прошло — завтра
    if (res.time && !res.due) {
      const [h, m] = res.time.split(':').map(Number);
      setDate(h * 60 + m > now.getHours() * 60 + now.getMinutes() ? today : plus(1));
    }

    // убрать «срок выполнения», «дедлайн» и висящие предлоги
    if (res.due) take(rx('(?:крайний\\s+)?срок(?:ом)?(?:\\s+(?:выполнения|сдачи|исполнения))?|дедлайн\\S*'), () => {});
    const STOP = /^(до|к|ко|в|во|на|и|по|а|срок|сроком|дедлайн|около|это|до конца)$/i;
    let words = orig.replace(/\s+/g, ' ').trim().split(' ').filter(Boolean);
    const clean = w => w.replace(/^[.,:;!?—–-]+|[.,:;!?—–-]+$/g, '');
    while (words.length && (STOP.test(clean(words[words.length - 1])) || !clean(words[words.length - 1]))) words.pop();
    while (words.length && (STOP.test(clean(words[0])) || !clean(words[0]))) words.shift();
    let title = words.join(' ').replace(/\s+([.,!?;:])/g, '$1').replace(/[\s,;:—–-]+$/, '').trim();
    title = title.charAt(0).toUpperCase() + title.slice(1);
    res.title = title;
    return res;
  }

  root.parseVoice = parseVoice;
  if (typeof module !== 'undefined') module.exports = parseVoice;
})(typeof window !== 'undefined' ? window : globalThis);
