'use strict';

// The strip and the large map share a snapshot of the public table. Build it
// on phase changes so voting and card animations can't reveal results early.
const QuestMap = (() => {
  const trigger = document.querySelector('#mapOpen');
  const states = {
    won: 'สำเร็จ',
    lost: 'ล้มเหลว',
    blocked: 'โหวตไม่ผ่านครบ 5 ครั้ง',
    upcoming: 'ยังไม่ถึงด่านนี้',
    current: 'ด่านปัจจุบัน',
  };
  const phases = {
    intro: 'เตรียมเกม',
    deal: 'แจกไพ่',
    flip: 'เปิดไพ่บทบาท',
    role: 'รับบทบาท',
    nominate: 'จัดทีม',
    handover: 'ส่งดาบ',
    vote: 'โหวตทีม',
    voting: 'กำลังลงมติ',
    mark: 'ทายเมอร์ลิน',
    ritual: 'ส่งไพ่ลงจอก',
    mix: 'สับไพ่',
    reveal: 'เปิดผลภารกิจ',
  };
  const person =
    '<svg viewBox="0 0 16 20" aria-hidden="true"><circle cx="8" cy="5" r="4"/><path d="M1 18v-2a7 6 0 0 1 14 0v2Z"/></svg>';
  const expand =
    '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 3h7v7M21 3l-7 7M10 21H3v-7m7 0-7 7"/></svg>';
  const path = 'M15 56 C21 56 25 41 32.5 41 S43 55 50 55 S61 41 67.5 41 S79 55 85 55';
  const trail =
    '<svg class="trail" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">' +
    '<path d="' +
    path +
    '"/><path d="' +
    path +
    '"/></svg>';
  let report;

  function snapshot(g, who) {
    const { missions, plan, phase, outcome, rejections } = g;
    const done = missions.length;
    const blocked = outcome === 'deadlock';
    // The route closes after the third success, before a winner is known.
    const questsOver = Boolean(outcome) || phase === 'mark';
    const index = phase === 'result' || (questsOver && !blocked) ? done - 1 : done;
    const count = g.players.length;
    const title =
      phase === 'intro'
        ? 'วง ' + count + ' คน'
        : outcome
          ? outcome === 'escaped'
            ? 'อัศวินชนะ'
            : outcome === 'assassination'
              ? 'โจรพลิกชนะ'
              : 'โจรชนะ'
          : phase === 'verdict'
            ? rejections
              ? 'ทีมไม่ผ่าน'
              : 'ทีมผ่านมติ'
            : phase === 'result'
              ? 'ผลด่าน ' + done + (missions[index].success ? ' สำเร็จ' : ' ล้มเหลว')
              : phase === 'mark'
                ? phases.mark
                : 'ด่าน ' + (index + 1) + ' · ' + phases[phase];
    const stops = plan.map(({ size }, i) => {
      const result = missions[i];
      let state = 'upcoming';
      if (result) state = result.success ? 'won' : 'lost';
      else if (i === done && blocked) state = 'blocked';
      else if (i === done && !questsOver) state = 'current';
      const entries = g.history.filter((h) => h.mission === i + 1 && h.open);
      const votes = entries.map((h) => {
        const yes = h.votes.filter(Boolean).length;
        return { captain: who(h.leader), team: h.team.map(who), yes, no: count - yes, pass: h.pass };
      });
      return { size, state, votes, failures: result?.curses };
    });
    return {
      stops,
      index,
      title,
      phase,
      questsOver,
      rejections,
      outcome,
      count,
      leader: who(g.leader),
      team: g.team.map(who),
      ...RoundRules.score(g),
    };
  }

  function statusText(state) {
    if (state === 'upcoming' && report.questsOver) return 'จบภารกิจก่อนถึงด่านนี้';
    return states[state];
  }

  function route(big) {
    const tag = big ? 'button' : 'span';
    return (
      '<span class="terrain">' +
      trail +
      report.stops
        .map(({ state, size }, i) => {
          const n = i + 1;
          const badge = state === 'won' ? '✓' : state === 'lost' ? '×' : state === 'blocked' ? '!' : '';
          const control = big
            ? ' type="button" data-quest="' + n + '" aria-controls="questDetail" aria-pressed="false"'
            : '';
          return (
            '<' +
            tag +
            ' class="waypoint" data-state="' +
            state +
            '" data-size="' +
            size +
            '"' +
            control +
            (state === 'current' ? ' aria-current="step"' : '') +
            ' aria-label="ด่าน ' +
            n +
            ' ใช้ ' +
            size +
            ' คน · ' +
            statusText(state) +
            '">' +
            '<span class="mapCoin">' +
            size +
            person +
            (badge ? '<b>' + badge + '</b>' : '') +
            '</span>' +
            '<span class="mapLabel">ด่าน ' +
            n +
            '</span></' +
            tag +
            '>'
          );
        })
        .join('') +
      '</span>'
    );
  }

  function track(large) {
    const total = report.rejections;
    return (
      '<span class="rejectionRow" ' +
      (large ? '' : 'id="voteTrack"') +
      ' data-total="' +
      total +
      '">' +
      '<span class="trackTitle">โหวตไม่ผ่าน</span>' +
      '<span class="rejections">' +
      Array.from(
        { length: 5 },
        (_, i) => '<span data-rejected="' + (i < total) + '">' + (i < total ? '×' : i + 1) + '</span>',
      ).join('') +
      '</span>' +
      (large ? '<strong>' + total + '/5</strong>' : '') +
      '</span>'
    );
  }

  function update(g, who) {
    report = snapshot(g, who);
    const { title, rejections } = report;
    trigger.setAttribute(
      'aria-label',
      'ขยายแผนที่ภารกิจ · ' + title + ' · โหวตไม่ผ่าน ' + rejections + ' จาก 5 ครั้ง',
    );
    trigger.innerHTML =
      route(false) +
      '<span class="mapCaption">' +
      '<span class="journeyPhase" aria-live="polite">' +
      title +
      '</span>' +
      track(false) +
      '<span class="expandMap"><span>ขยายแผนที่</span>' +
      expand +
      '</span></span>';
  }

  function details(i) {
    const { stops, phase, title, team, leader, questsOver } = report;
    const { state, size, votes, failures } = stops[i];
    const live = state === 'current';
    const pending = live && ['nominate', 'handover', 'vote', 'voting'].includes(phase);
    let text = statusText(state);
    if (live) text = phase === 'result' ? 'ด่านถัดไป' : phases[phase] || title;
    let body =
      '<div class="questSummary" data-state="' +
      state +
      '"><h3>ด่าน ' +
      (i + 1) +
      ' · ' +
      size +
      ' คน</h3><b>' +
      text +
      '</b></div>';
    if (failures !== undefined)
      body += '<p>ไพ่สำเร็จ ' + (size - failures) + ' ใบ · ไพ่ล้มเหลว ' + failures + ' ใบ</p>';
    if (pending) {
      const choosing = phase === 'nominate' || phase === 'handover';
      body +=
        '<p>ผู้นำทีม · ' +
        leader +
        (team.length ? '　' + (choosing ? 'เลือกแล้ว' : 'เสนอ') + ' ' + team.join(' · ') : '') +
        '</p>';
    } else if (!votes.length && !questsOver) {
      body += '<p>จัดทีม ' + size + ' คน · ไพ่ล้มเหลว 1 ใบทำให้ภารกิจล้มเหลว</p>';
    }
    if (live && (phase === 'nominate' || phase === 'vote')) {
      body +=
        '<p class="mapNext">' +
        (phase === 'vote'
          ? 'ต้องได้เสียงเห็นชอบอย่างน้อย ' + (Math.floor(report.count / 2) + 1) + ' เสียง'
          : team.length === size
            ? 'เลือกครบแล้ว เสนอทีมให้สภาลงมติได้เลย'
            : 'ยังต้องเลือกอีก ' + (size - team.length) + ' คน') +
        '</p>';
    }
    return (
      body +
      votes
        .slice()
        .reverse()
        .map(
          ({ captain, team, yes, no, pass }, idx) =>
            '<div class="mapBallot"><b>มติที่ ' +
            (votes.length - idx) +
            ' · ' +
            captain +
            ' เสนอทีม</b>' +
            '<span class="' +
            (pass ? 'passed' : 'rejected') +
            '">' +
            (pass ? 'ผ่าน' : 'ไม่ผ่าน') +
            ' · เห็นชอบ ' +
            yes +
            ' คัดค้าน ' +
            no +
            '</span>' +
            '<span>' +
            team.join(' · ') +
            '</span></div>',
        )
        .join('')
    );
  }

  function open(pop) {
    const { index, good, bad, rejections, title } = report;
    const endings = {
      deadlock: 'ทีมไม่ผ่านครบ 5 ครั้ง ฝ่ายโจรชนะ',
      assassination: 'มือสังหารทายเมอร์ลินถูก โจรพลิกชนะ',
      escaped: 'ผ่าน 3 ด่านและเมอร์ลินรอด อัศวินชนะ',
      sabotage: 'ภารกิจล้มเหลวครบ 3 ด่าน โจรชนะ',
    };
    const hint =
      endings[report.outcome] ||
      (report.phase === 'mark'
        ? 'อัศวินผ่าน 3 ด่านแล้ว มือสังหารทายเมอร์ลินได้ครั้งเดียว'
        : rejections === 4
          ? 'หากทีมถัดไปไม่ผ่าน ฝ่ายโจรชนะทันที'
          : 'ไม่ผ่านติดกัน 5 ครั้งในด่านเดียว โจรชนะ');
    pop(
      'แผนที่ภารกิจ',
      '<section id="atlas"><div class="mapScore"><span>อัศวิน <b>' +
        good +
        '/3</b></span>' +
        '<strong>' +
        title +
        '</strong><span>โจร <b>' +
        bad +
        '/3</b></span></div>' +
        route(true) +
        '<div class="mapLegend"><span>' +
        person +
        ' จำนวนคน</span><span>✓ สำเร็จ</span><span>× ล้มเหลว</span></div>' +
        '<div class="voteReport">' +
        track(true) +
        '<span>' +
        hint +
        '</span></div>' +
        '<div id="questDetail" tabindex="0" role="region" aria-label="รายงานประจำด่าน" aria-live="polite"></div>' +
        '<small class="mapHelp">แตะหมุดบนแผนที่เพื่อดูแต่ละด่าน</small></section>',
    );
    const buttons = document.querySelectorAll('#atlas [data-quest]');
    function select(i) {
      buttons.forEach((btn, n) => btn.setAttribute('aria-pressed', n === i));
      const panel = document.querySelector('#questDetail');
      panel.innerHTML = details(i);
      panel.scrollTop = 0;
    }
    buttons.forEach((btn, i) => (btn.onclick = () => select(i)));
    select(index);
  }
  return { update, open };
})();
