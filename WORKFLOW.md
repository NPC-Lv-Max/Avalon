# จากไอเดียสู่เกมเว็บที่เปิดให้เล่น

ใช้ `game-development` เลือก Skill ตามงาน เริ่มจากขั้นที่ค้างใน HANDOFF.md สำหรับงานแก้บั๊กให้เริ่มจากการทำซ้ำปัญหา แล้วตรวจขั้นที่ได้รับผลกระทบ

| ขั้น | Skills ที่เกี่ยวข้อง | สิ่งที่ต้องตรวจให้ได้ |
|---|---|---|
| 1. กำหนดประสบการณ์ | game-development, game-design | อธิบายสิ่งที่ผู้เล่นทำในหนึ่งรอบ เวลาเล่น และเงื่อนไขชนะได้ |
| 2. ทดสอบสมดุลบนกระดาษ | game-design | ลองจำนวนผู้เล่นต่ำสุดและสูงสุด ทางตัน ผลเสมอ และเงื่อนไขจบเกม |
| 3. วางแผน | writing-plans | แยกงานให้เล่นจบหนึ่งรอบได้ก่อนเพิ่มลูกเล่น กำหนดเกณฑ์รับงาน |
| 4. เลือกโครงสร้าง | web-games, architecture, database-design | ระบุสถานะเกม เหตุการณ์ที่เปลี่ยนสถานะ ข้อมูลที่เก็บและอายุห้อง |
| 5. ออกแบบห้อง | multiplayer | เซิร์ฟเวอร์ตัดสินผล ตรวจสิทธิ์ทุกคำสั่ง รองรับคำสั่งซ้ำและการกลับเข้าห้อง |
| 6. ออกแบบหน้าจอ | frontend-design, game-art, game-audio | อ่านภาษาไทยได้บนมือถือ มีตัวบอกตาและทางเลือกปิดเสียง |
| 7. พัฒนากติกา | test-driven-development, testing-patterns | เขียนกรณีทดสอบก่อนแก้โค้ด ตรวจทั้งคำสั่งที่ถูกต้องและผิดลำดับ |
| 8. ทดสอบหลายผู้เล่น | playwright, multiplayer | แยกเซสชันผู้เล่น จำลองเริ่มเกม หลุด กลับเข้า จบรอบ และเล่นใหม่ |
| 9. ตรวจข้อมูลส่วนตัว | multiplayer, security-best-practices เมื่อขอตรวจความปลอดภัย | ตรวจข้อมูลที่ส่งจริงให้ผู้เล่นและผู้ชมก่อนเฉลย ป้องกันข้อมูลลับหลุดในข้อความและบันทึก |
| 10. ทดลองเล่น | game-design, web-games | แยกผลจำลองกับผู้เล่นจริง บันทึกเวลาต่อรอบ ความสับสน และผลชนะตามจำนวนคน |
| 11. แก้ปัญหา | systematic-debugging, gh-fix-ci เมื่อขอแก้ GitHub Actions ของ PR | เก็บขั้นตอนทำซ้ำ หาต้นเหตุ เพิ่มการทดสอบกันบั๊กกลับมา |
| 12. ตรวจรุ่น | verification-before-completion | ทบทวน diff รันชุดทดสอบและ build จดผลจริงและข้อจำกัด |
| 13. เผยแพร่ | deployment-procedures | ยืนยันผู้ให้บริการและการเปิดจริง ทดสอบรุ่นทดลอง สำรองข้อมูล เตรียมย้อนรุ่น |
| 14. หลังเปิดเล่น | deployment-procedures, systematic-debugging | ตรวจรุ่นที่ให้บริการ สร้างห้อง ทวนการเล่น ดูข้อผิดพลาดและการหลุด อัปเดต HANDOFF.md |

## ชุดที่ติดตั้ง

- [Antigravity Kit](https://github.com/vudovn/antigravity-kit/tree/549ba3dc2eb1d40fccb5b6d792eba4101c80cd69/.agents/skills) ใช้ [MIT](.agents/skills/game-development/LICENSE) คัดลอกชุด [game-development](.agents/skills/game-development/SKILL.md) ทั้งชุด 11 ตัว รวม 2d-games, 3d-games, mobile-games, pc-games และ vr-ar ที่เก็บไว้ใช้ตามแพลตฟอร์มในอนาคต หากเริ่มเกมอื่นให้คัดลอกทั้งโฟลเดอร์พร้อม LICENSE ไปที่ .agents/skills ของเกมนั้น
- ส่วนกลางจากแหล่งเดียวกันใน ~/.agents/skills มี architecture, database-design, deployment-procedures, frontend-design และ testing-patterns
- ส่วนกลางจาก [OpenAI Skills](https://github.com/openai/skills/tree/49f948faa9258a0c61caceaf225e179651397431/skills/.curated) ใน $CODEX_HOME/skills หรือ ~/.codex/skills มี playwright, security-best-practices และ gh-fix-ci พร้อมใบอนุญาตแต่ละตัว
- writing-plans, test-driven-development, systematic-debugging และ verification-before-completion มาจากปลั๊กอิน Superpowers ที่มีอยู่ในแชทนี้ เครื่องอื่นต้องตรวจว่ามีปลั๊กอินก่อนเรียกใช้

## เมื่อตั้งเครื่องใหม่

เปิด Codex ในราก repo เพื่อให้เห็น Skills เกม ใช้ Python 3 และ Git รัน `python3 scripts/install-general-skills.py` เพื่อติดตั้งส่วนกลางจากคอมมิตที่ระบุ สคริปต์ข้ามชื่อที่มีอยู่แล้ว เปิดเซสชันใหม่หากรายการยังไม่อัปเดต ตรวจด้วย /skills ว่าเห็น game-design ใน repo และเห็น architecture เมื่ออยู่นอก repo ด้วย

Playwright ใช้ npx และต้องมีเบราว์เซอร์สำหรับทดสอบ ส่วน gh-fix-ci ใช้ GitHub CLI ที่ลงชื่อเข้าใช้แล้ว การติดตั้ง Skills ไม่เปิดบริการออนไลน์หรือกำหนดผู้ให้บริการ
