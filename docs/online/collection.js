'use strict';

// Cosmetic IDs stay fixed across profiles, online rooms and the character book.
// The server uses the same eligibility check as the fitting room.
const Collection = (() => {
  const items = [
    ['เอลดัน', 'ดาบงาช้าง'],
    ['บราม', 'ผู้เฝ้าประตู', 'games', 1],
    ['ไอรา', 'ปีกคลื่น', 'wins', 1],
    ['เวสเปอร์', 'ผู้เขียนดาว'],
    ['มอสส์', 'สวนในขวด', 'games', 2],
    ['เนวา', 'เกล็ดเหมันต์', 'wins', 2],
    ['ลีอา', 'ผู้ถือแสง'],
    ['โอเรน', 'ระฆังสนธยา', 'games', 3],
    ['มิรา', 'ธารมุก', 'wins', 3],
    ['ออเรเลีย', 'ราชินีสุริยัน'],
    ['โรแวน', 'ราชันพฤกษา', 'games', 5],
    ['เซลีน', 'ทายาทจันทร์', 'wins', 5],
    ['ฟอลิโอ', 'ผู้รักษาหน้าสุดท้าย', 'games', 10],
  ].map(([name, title, stat, goal], id) => Object.freeze({ id, name, title, stat, goal }));
  const tints = [{ name: 'ดั้งเดิม' }, { name: 'ไพลิน' }, { name: 'ทับทิม', stat: 'wins', goal: 1 }].map(
    Object.freeze,
  );

  function unlocked(profile, item) {
    return (
      !!item &&
      (!item.stat || (Number.isSafeInteger(profile?.[item.stat]) && profile[item.stat] >= item.goal))
    );
  }
  function available(profile, avatar, tint) {
    return (
      Number.isSafeInteger(avatar) &&
      Number.isSafeInteger(tint) &&
      unlocked(profile, items[avatar]) &&
      unlocked(profile, tints[tint])
    );
  }
  return Object.freeze({
    items: Object.freeze(items),
    tints: Object.freeze(tints),
    name: (id) => (Number.isSafeInteger(id) ? items[id]?.name : undefined),
    available,
  });
})();

if (typeof module !== 'undefined') module.exports = Collection;
else window.Collection = Collection;
