/**
 * TU × THE Sustainability Impact Ratings — Activity Mapper (backend)
 * ------------------------------------------------------------------
 * Google Apps Script web app ที่ผูกกับ Google Sheet ฐานข้อมูล
 *  - analyze : อ่าน URL (เว็บไซต์/เฟซบุ๊ก) → ให้ Claude สกัดข้อมูลกิจกรรมและ map กับตัวชี้วัด THE
 *  - save    : บันทึกข้อมูลที่ผู้ใช้ตรวจทานและอนุมัติแล้วลงชีต
 *  - meta    : ส่งรายชื่อหน่วยงาน ศูนย์การศึกษา และตัวชี้วัด ให้หน้าเว็บ
 *  - recent  : รายการที่บันทึกล่าสุด
 *
 * Script Properties ที่ต้องตั้ง (Project Settings → Script properties)
 *  ANTHROPIC_API_KEY  (จำเป็น)  คีย์ Claude API จาก console.anthropic.com
 *  ACCESS_CODE        (แนะนำ)  รหัสทีมที่ต้องกรอกในหน้าเว็บ ป้องกันคนนอกใช้คีย์
 *  CLAUDE_MODEL       (ไม่บังคับ) ค่าเริ่มต้น claude-sonnet-5-5
 *
 * ไฟล์นี้สร้างจาก Code.template.gs ด้วย scripts/build.py — แก้ที่ template แล้ว build ใหม่
 */

var DEFAULT_MODEL = 'claude-sonnet-5-5';
var TZ = 'Asia/Bangkok';

var SHEET_ACTIVITIES = 'Activities';
var SHEET_LONG = 'Mapping_Long';
var SHEET_INDICATORS = 'Indicators';
var SHEET_UNITS = 'Units';

var CAMPUSES = ['ท่าพระจันทร์', 'รังสิต', 'ลำปาง', 'พัทยา', 'ออนไลน์', 'นอกมหาวิทยาลัย', 'ไม่ระบุ'];
var UNIT_TYPES = ['คณะ', 'วิทยาลัย', 'สถาบัน', 'ส่วนกลาง', 'หน่วยงานภายในคณะ', 'องค์กรนักศึกษา', 'ส่วนงานอื่น', 'ภาคีภายนอก'];
var STATUSES = ['อนุมัติโดยผู้บันทึก', 'ผ่านการตรวจทาน', 'ต้องแก้ไข', 'ใช้เป็นหลักฐาน THE แล้ว'];

var ACTIVITY_HEADERS = [
  'Record ID', 'บันทึกเมื่อ', 'ผู้บันทึก', 'วันที่จัดกิจกรรม (เริ่ม)', 'วันที่สิ้นสุด', 'ปีข้อมูล (ค.ศ.)',
  'ชื่อกิจกรรม', 'ชื่อกิจกรรม (EN)', 'หน่วยงานผู้จัด (ทั้งหมด)', 'หน่วยงานหลัก', 'ประเภทหน่วยงาน',
  'ศูนย์การศึกษา', 'สถานที่', 'รูปแบบ', 'กลุ่มเป้าหมาย', 'จำนวนผู้เข้าร่วม', 'ภาคีภายนอก',
  'SDG หลัก', 'SDG ที่เกี่ยวข้อง', 'รหัสตัวชี้วัด THE', 'ชื่อตัวชี้วัด THE', 'เหตุผลการ map',
  'ความมั่นใจของ AI', 'สรุปกิจกรรม', 'ลิงก์ต้นทาง', 'ประเภทแหล่งข้อมูล', 'ลิงก์หลักฐานเพิ่มเติม',
  'สถานะการตรวจทาน', 'ผู้ใช้แก้ผล AI', 'หมายเหตุ'
];
var LONG_HEADERS = [
  'Record ID', 'วันที่จัดกิจกรรม', 'ปีข้อมูล (ค.ศ.)', 'ชื่อกิจกรรม', 'หน่วยงาน', 'ประเภทหน่วยงาน',
  'เป็นหน่วยงานหลัก', 'ศูนย์การศึกษา', 'SDG', 'รหัสตัวชี้วัด THE', 'ชื่อตัวชี้วัด THE', 'ลิงก์ต้นทาง', 'บันทึกเมื่อ'
];

/* ---------- embedded starter data (also written to the Indicators / Units tabs) ---------- */
var EMBEDDED_INDICATORS = [{"code": "1.1", "sdg": 1, "metric": "1.1", "metric_title": "Research on poverty", "title": "Research on poverty (bibliometric, from Scopus/SciVal)", "type": "research"}, {"code": "1.2.1", "sdg": 1, "metric": "1.2", "metric_title": "Proportion of students receiving financial aid to attend university because of poverty", "title": "Low income students receiving financial aid", "type": "quantitative"}, {"code": "1.3.1", "sdg": 1, "metric": "1.3", "metric_title": "University anti-poverty programmes", "title": "Bottom financial quintile admission target", "type": "evidence"}, {"code": "1.3.2", "sdg": 1, "metric": "1.3", "metric_title": "University anti-poverty programmes", "title": "Bottom financial quintile student success", "type": "evidence"}, {"code": "1.3.3", "sdg": 1, "metric": "1.3", "metric_title": "University anti-poverty programmes", "title": "Low-income student support", "type": "evidence"}, {"code": "1.3.4", "sdg": 1, "metric": "1.3", "metric_title": "University anti-poverty programmes", "title": "Bottom financial quintile student support", "type": "evidence"}, {"code": "1.3.5", "sdg": 1, "metric": "1.3", "metric_title": "University anti-poverty programmes", "title": "Low or lower-middle income countries student support", "type": "evidence"}, {"code": "1.4.1", "sdg": 1, "metric": "1.4", "metric_title": "Community anti-poverty programmes", "title": "Local start-up assistance", "type": "evidence"}, {"code": "1.4.2", "sdg": 1, "metric": "1.4", "metric_title": "Community anti-poverty programmes", "title": "Local start-up financial assistance", "type": "evidence"}, {"code": "1.4.3", "sdg": 1, "metric": "1.4", "metric_title": "Community anti-poverty programmes", "title": "Programmes for services access", "type": "evidence"}, {"code": "1.4.4", "sdg": 1, "metric": "1.4", "metric_title": "Community anti-poverty programmes", "title": "Policy addressing poverty", "type": "evidence"}, {"code": "2.1", "sdg": 2, "metric": "2.1", "metric_title": "Research on hunger", "title": "Research on hunger (bibliometric, from Scopus/SciVal)", "type": "research"}, {"code": "2.2.1", "sdg": 2, "metric": "2.2", "metric_title": "Campus food waste", "title": "Campus food waste tracking", "type": "evidence"}, {"code": "2.2.2", "sdg": 2, "metric": "2.2", "metric_title": "Campus food waste", "title": "Campus food waste (per person)", "type": "quantitative"}, {"code": "2.3.1", "sdg": 2, "metric": "2.3", "metric_title": "Student hunger", "title": "Student food insecurity and hunger", "type": "evidence"}, {"code": "2.3.2", "sdg": 2, "metric": "2.3", "metric_title": "Student hunger", "title": "Students hunger interventions", "type": "evidence"}, {"code": "2.3.3", "sdg": 2, "metric": "2.3", "metric_title": "Student hunger", "title": "Sustainable food choices on campus", "type": "evidence"}, {"code": "2.3.4", "sdg": 2, "metric": "2.3", "metric_title": "Student hunger", "title": "Healthy and affordable food choices", "type": "evidence"}, {"code": "2.3.5", "sdg": 2, "metric": "2.3", "metric_title": "Student hunger", "title": "Staff hunger interventions", "type": "evidence"}, {"code": "2.4.1", "sdg": 2, "metric": "2.4", "metric_title": "Proportion of graduates in agriculture and aquaculture including sustainability aspects", "title": "Proportion of graduates in agriculture and aquaculture", "type": "quantitative"}, {"code": "2.5.1", "sdg": 2, "metric": "2.5", "metric_title": "National hunger", "title": "Access to food security knowledge", "type": "evidence"}, {"code": "2.5.2", "sdg": 2, "metric": "2.5", "metric_title": "National hunger", "title": "Events for local farmers and food producers", "type": "evidence"}, {"code": "2.5.3", "sdg": 2, "metric": "2.5", "metric_title": "National hunger", "title": "University access to local farmers and food producers", "type": "evidence"}, {"code": "2.5.4", "sdg": 2, "metric": "2.5", "metric_title": "National hunger", "title": "Sustainable food purchases", "type": "evidence"}, {"code": "3.1", "sdg": 3, "metric": "3.1", "metric_title": "Research on health and well-being", "title": "Research on health and well-being (bibliometric, from Scopus/SciVal)", "type": "research"}, {"code": "3.2.1", "sdg": 3, "metric": "3.2", "metric_title": "Number graduating in health professions", "title": "Proportion of graduates in health professions", "type": "quantitative"}, {"code": "3.3.1", "sdg": 3, "metric": "3.3", "metric_title": "Collaborations and health services", "title": "Current collaborations with health institutions", "type": "evidence"}, {"code": "3.3.2", "sdg": 3, "metric": "3.3", "metric_title": "Collaborations and health services", "title": "Health outreach programmes", "type": "evidence"}, {"code": "3.3.3", "sdg": 3, "metric": "3.3", "metric_title": "Collaborations and health services", "title": "Shared sports facilities", "type": "evidence"}, {"code": "3.3.4", "sdg": 3, "metric": "3.3", "metric_title": "Collaborations and health services", "title": "Sexual and reproductive health care services for students", "type": "evidence"}, {"code": "3.3.5", "sdg": 3, "metric": "3.3", "metric_title": "Collaborations and health services", "title": "Mental health support for students", "type": "evidence"}, {"code": "3.3.6", "sdg": 3, "metric": "3.3", "metric_title": "Collaborations and health services", "title": "Smoke-free policy", "type": "evidence"}, {"code": "3.3.7", "sdg": 3, "metric": "3.3", "metric_title": "Collaborations and health services", "title": "Mental health support for staff", "type": "evidence"}, {"code": "4.1", "sdg": 4, "metric": "4.1", "metric_title": "Research on early years and lifelong learning education", "title": "Research on early years and lifelong learning education (bibliometric, from Scopus/SciVal)", "type": "research"}, {"code": "4.2.1", "sdg": 4, "metric": "4.2", "metric_title": "Proportion of graduates with teaching qualification", "title": "Proportion of graduates with relevant qualification for teaching", "type": "quantitative"}, {"code": "4.3.1", "sdg": 4, "metric": "4.3", "metric_title": "Lifelong learning measures", "title": "Public resources (lifelong learning)", "type": "evidence"}, {"code": "4.3.2", "sdg": 4, "metric": "4.3", "metric_title": "Lifelong learning measures", "title": "Public events (lifelong learning)", "type": "evidence"}, {"code": "4.3.3", "sdg": 4, "metric": "4.3", "metric_title": "Lifelong learning measures", "title": "Vocational training events (lifelong learning)", "type": "evidence"}, {"code": "4.3.4", "sdg": 4, "metric": "4.3", "metric_title": "Lifelong learning measures", "title": "Education outreach activities beyond campus", "type": "evidence"}, {"code": "4.3.5", "sdg": 4, "metric": "4.3", "metric_title": "Lifelong learning measures", "title": "Lifelong learning access policy", "type": "evidence"}, {"code": "4.4.1", "sdg": 4, "metric": "4.4", "metric_title": "Proportion of first-generation students", "title": "Proportion of first-generation students", "type": "quantitative"}, {"code": "5.1", "sdg": 5, "metric": "5.1", "metric_title": "Research on gender equality", "title": "Research on gender equality (bibliometric, from Scopus/SciVal)", "type": "research"}, {"code": "5.2.1", "sdg": 5, "metric": "5.2", "metric_title": "Proportion of first-generation female students", "title": "Proportion of women first-generation", "type": "quantitative"}, {"code": "5.3.1", "sdg": 5, "metric": "5.3", "metric_title": "Student access measures", "title": "Tracking access measures", "type": "evidence"}, {"code": "5.3.2", "sdg": 5, "metric": "5.3", "metric_title": "Student access measures", "title": "Policy for women applications and entry", "type": "evidence"}, {"code": "5.3.3", "sdg": 5, "metric": "5.3", "metric_title": "Student access measures", "title": "Women's access schemes", "type": "evidence"}, {"code": "5.3.4", "sdg": 5, "metric": "5.3", "metric_title": "Student access measures", "title": "Women's application in underrepresented subjects", "type": "evidence"}, {"code": "5.4.1", "sdg": 5, "metric": "5.4", "metric_title": "Proportion of senior female academics", "title": "Proportion of senior female academics", "type": "quantitative"}, {"code": "5.5.1", "sdg": 5, "metric": "5.5", "metric_title": "Proportion of women receiving degrees", "title": "Proportion of female degrees awarded", "type": "quantitative"}, {"code": "5.6.1", "sdg": 5, "metric": "5.6", "metric_title": "Women's progress measures", "title": "Policy of non-discrimination against women", "type": "evidence"}, {"code": "5.6.2", "sdg": 5, "metric": "5.6", "metric_title": "Women's progress measures", "title": "Non-discrimination policies for transgender", "type": "evidence"}, {"code": "5.6.3", "sdg": 5, "metric": "5.6", "metric_title": "Women's progress measures", "title": "Maternity policy", "type": "evidence"}, {"code": "5.6.4", "sdg": 5, "metric": "5.6", "metric_title": "Women's progress measures", "title": "Childcare facilities for students", "type": "evidence"}, {"code": "5.6.5", "sdg": 5, "metric": "5.6", "metric_title": "Women's progress measures", "title": "Childcare facilities for staff and faculty", "type": "evidence"}, {"code": "5.6.6", "sdg": 5, "metric": "5.6", "metric_title": "Women's progress measures", "title": "Women's mentoring schemes", "type": "evidence"}, {"code": "5.6.7", "sdg": 5, "metric": "5.6", "metric_title": "Women's progress measures", "title": "Track women's graduation rate", "type": "evidence"}, {"code": "5.6.8", "sdg": 5, "metric": "5.6", "metric_title": "Women's progress measures", "title": "Policies protecting those reporting discrimination", "type": "evidence"}, {"code": "5.6.9", "sdg": 5, "metric": "5.6", "metric_title": "Women's progress measures", "title": "Paternity policy", "type": "evidence"}, {"code": "6.1", "sdg": 6, "metric": "6.1", "metric_title": "Research on water", "title": "Research on water (bibliometric, from Scopus/SciVal)", "type": "research"}, {"code": "6.2.1", "sdg": 6, "metric": "6.2", "metric_title": "Water consumption per person", "title": "Water consumption tracking", "type": "evidence"}, {"code": "6.2.2", "sdg": 6, "metric": "6.2", "metric_title": "Water consumption per person", "title": "Water consumption per person", "type": "quantitative"}, {"code": "6.3.1", "sdg": 6, "metric": "6.3", "metric_title": "Water usage and care", "title": "Wastewater treatment", "type": "evidence"}, {"code": "6.3.2", "sdg": 6, "metric": "6.3", "metric_title": "Water usage and care", "title": "Preventing water system pollution", "type": "evidence"}, {"code": "6.3.3", "sdg": 6, "metric": "6.3", "metric_title": "Water usage and care", "title": "Free drinking water provided", "type": "evidence"}, {"code": "6.3.4", "sdg": 6, "metric": "6.3", "metric_title": "Water usage and care", "title": "Water-conscious building standards", "type": "evidence"}, {"code": "6.3.5", "sdg": 6, "metric": "6.3", "metric_title": "Water usage and care", "title": "Water-conscious planting", "type": "evidence"}, {"code": "6.4.1", "sdg": 6, "metric": "6.4", "metric_title": "Water reuse", "title": "Water reuse policy", "type": "evidence"}, {"code": "6.4.2", "sdg": 6, "metric": "6.4", "metric_title": "Water reuse", "title": "Water reuse measurement", "type": "evidence"}, {"code": "6.5.1", "sdg": 6, "metric": "6.5", "metric_title": "Water in the community", "title": "Water management educational opportunities", "type": "evidence"}, {"code": "6.5.3", "sdg": 6, "metric": "6.5", "metric_title": "Water in the community", "title": "Off-campus water conservation support", "type": "evidence"}, {"code": "6.5.4", "sdg": 6, "metric": "6.5", "metric_title": "Water in the community", "title": "Sustainable water extraction on campus", "type": "evidence"}, {"code": "6.5.5", "sdg": 6, "metric": "6.5", "metric_title": "Water in the community", "title": "Cooperation on water security", "type": "evidence"}, {"code": "6.5.6", "sdg": 6, "metric": "6.5", "metric_title": "Water in the community", "title": "Promoting conscious water usage on campus", "type": "evidence"}, {"code": "6.5.7", "sdg": 6, "metric": "6.5", "metric_title": "Water in the community", "title": "Promoting conscious water usage in the wider community", "type": "evidence"}, {"code": "7.1", "sdg": 7, "metric": "7.1", "metric_title": "Research on clean energy", "title": "Research on clean energy (bibliometric, from Scopus/SciVal)", "type": "research"}, {"code": "7.2.1", "sdg": 7, "metric": "7.2", "metric_title": "University measures towards affordable and clean energy", "title": "Energy-efficient renovation and building", "type": "evidence"}, {"code": "7.2.2", "sdg": 7, "metric": "7.2", "metric_title": "University measures towards affordable and clean energy", "title": "Upgrade buildings to higher energy efficiency", "type": "evidence"}, {"code": "7.2.3", "sdg": 7, "metric": "7.2", "metric_title": "University measures towards affordable and clean energy", "title": "Carbon reduction and emission reduction process", "type": "evidence"}, {"code": "7.2.4", "sdg": 7, "metric": "7.2", "metric_title": "University measures towards affordable and clean energy", "title": "Plan to reduce energy consumption", "type": "evidence"}, {"code": "7.2.5", "sdg": 7, "metric": "7.2", "metric_title": "University measures towards affordable and clean energy", "title": "Energy wastage identification", "type": "evidence"}, {"code": "7.2.6", "sdg": 7, "metric": "7.2", "metric_title": "University measures towards affordable and clean energy", "title": "Divestment policy", "type": "evidence"}, {"code": "7.3.1", "sdg": 7, "metric": "7.3", "metric_title": "Energy use density", "title": "Energy usage per sqm", "type": "quantitative"}, {"code": "7.4.1", "sdg": 7, "metric": "7.4", "metric_title": "Energy and the community", "title": "Local community outreach for energy efficiency", "type": "evidence"}, {"code": "7.4.2", "sdg": 7, "metric": "7.4", "metric_title": "Energy and the community", "title": "100% renewable energy pledge", "type": "evidence"}, {"code": "7.4.3", "sdg": 7, "metric": "7.4", "metric_title": "Energy and the community", "title": "Energy efficiency services for industry", "type": "evidence"}, {"code": "7.4.4", "sdg": 7, "metric": "7.4", "metric_title": "Energy and the community", "title": "Policy development for clean energy technology", "type": "evidence"}, {"code": "7.4.5", "sdg": 7, "metric": "7.4", "metric_title": "Energy and the community", "title": "Assistance to low-carbon innovation", "type": "evidence"}, {"code": "7.5.1", "sdg": 7, "metric": "7.5", "metric_title": "Low-carbon energy use", "title": "Low-carbon energy use", "type": "quantitative"}, {"code": "8.1", "sdg": 8, "metric": "8.1", "metric_title": "Research on economic growth and employment", "title": "Research on economic growth and employment (bibliometric, from Scopus/SciVal)", "type": "research"}, {"code": "8.2.1", "sdg": 8, "metric": "8.2", "metric_title": "Employment practice", "title": "Employment practice living wage", "type": "evidence"}, {"code": "8.2.2", "sdg": 8, "metric": "8.2", "metric_title": "Employment practice", "title": "Employment practice unions", "type": "evidence"}, {"code": "8.2.3", "sdg": 8, "metric": "8.2", "metric_title": "Employment practice", "title": "Employment policy on discrimination", "type": "evidence"}, {"code": "8.2.4", "sdg": 8, "metric": "8.2", "metric_title": "Employment practice", "title": "Employment policy modern slavery", "type": "evidence"}, {"code": "8.2.5", "sdg": 8, "metric": "8.2", "metric_title": "Employment practice", "title": "Employment practice equivalent rights outsourcing", "type": "evidence"}, {"code": "8.2.6", "sdg": 8, "metric": "8.2", "metric_title": "Employment practice", "title": "Employment policy pay scale equity", "type": "evidence"}, {"code": "8.2.7", "sdg": 8, "metric": "8.2", "metric_title": "Employment practice", "title": "Tracking pay scale for gender equity", "type": "evidence"}, {"code": "8.2.8", "sdg": 8, "metric": "8.2", "metric_title": "Employment practice", "title": "Employment practice appeal process", "type": "evidence"}, {"code": "8.2.9", "sdg": 8, "metric": "8.2", "metric_title": "Employment practice", "title": "Employment practice labour rights", "type": "evidence"}, {"code": "8.3.1", "sdg": 8, "metric": "8.3", "metric_title": "Expenditure per employee", "title": "Expenditure per employee", "type": "quantitative"}, {"code": "8.4.1", "sdg": 8, "metric": "8.4", "metric_title": "Proportion of students taking work placements", "title": "Proportion of students with work placements", "type": "quantitative"}, {"code": "8.5.1", "sdg": 8, "metric": "8.5", "metric_title": "Proportion of employees on secure contracts", "title": "Proportion of employees on secure contracts", "type": "quantitative"}, {"code": "9.1", "sdg": 9, "metric": "9.1", "metric_title": "Research on industry, innovation and infrastructure", "title": "Research on industry, innovation and infrastructure (bibliometric, from Scopus/SciVal)", "type": "research"}, {"code": "9.2.1", "sdg": 9, "metric": "9.2", "metric_title": "Patents citing university research", "title": "Number of patents citing research", "type": "quantitative"}, {"code": "9.3.1", "sdg": 9, "metric": "9.3", "metric_title": "University spin offs", "title": "Number of university spin offs", "type": "quantitative"}, {"code": "9.4.1", "sdg": 9, "metric": "9.4", "metric_title": "Research income from industry and commerce", "title": "Research income from industry and commerce per academic staff", "type": "quantitative"}, {"code": "10.1", "sdg": 10, "metric": "10.1", "metric_title": "Research on reduced inequalities", "title": "Research on reduced inequalities (bibliometric, from Scopus/SciVal)", "type": "research"}, {"code": "10.2.1", "sdg": 10, "metric": "10.2", "metric_title": "First-generation students", "title": "First-generation students", "type": "quantitative"}, {"code": "10.3.1", "sdg": 10, "metric": "10.3", "metric_title": "International students from developing countries", "title": "Proportion of international students from developing countries", "type": "quantitative"}, {"code": "10.4.1", "sdg": 10, "metric": "10.4", "metric_title": "Proportion of students with disabilities", "title": "Proportion of students with disabilities", "type": "quantitative"}, {"code": "10.5.1", "sdg": 10, "metric": "10.5", "metric_title": "Proportion of employees with disabilities", "title": "Proportion of employees with disabilities", "type": "quantitative"}, {"code": "10.6.1", "sdg": 10, "metric": "10.6", "metric_title": "Measures against discrimination", "title": "Non-discriminatory admissions policy", "type": "evidence"}, {"code": "10.6.2", "sdg": 10, "metric": "10.6", "metric_title": "Measures against discrimination", "title": "Access to university: track underrepresented groups applications", "type": "evidence"}, {"code": "10.6.3", "sdg": 10, "metric": "10.6", "metric_title": "Measures against discrimination", "title": "Access to university: underrepresented groups recruitment", "type": "evidence"}, {"code": "10.6.4", "sdg": 10, "metric": "10.6", "metric_title": "Measures against discrimination", "title": "Anti-discrimination policy", "type": "evidence"}, {"code": "10.6.5", "sdg": 10, "metric": "10.6", "metric_title": "Measures against discrimination", "title": "University diversity officer", "type": "evidence"}, {"code": "10.6.6", "sdg": 10, "metric": "10.6", "metric_title": "Measures against discrimination", "title": "Support for underrepresented groups", "type": "evidence"}, {"code": "10.6.7", "sdg": 10, "metric": "10.6", "metric_title": "Measures against discrimination", "title": "Accessible facilities", "type": "evidence"}, {"code": "10.6.8", "sdg": 10, "metric": "10.6", "metric_title": "Measures against discrimination", "title": "Disability support services", "type": "evidence"}, {"code": "10.6.9", "sdg": 10, "metric": "10.6", "metric_title": "Measures against discrimination", "title": "Disability access scheme", "type": "evidence"}, {"code": "10.6.10", "sdg": 10, "metric": "10.6", "metric_title": "Measures against discrimination", "title": "Disability accommodation policy", "type": "evidence"}, {"code": "10.6.11", "sdg": 10, "metric": "10.6", "metric_title": "Measures against discrimination", "title": "Anti-harassment policy", "type": "evidence"}, {"code": "11.1", "sdg": 11, "metric": "11.1", "metric_title": "Research on sustainable cities and communities", "title": "Research on sustainable cities and communities (bibliometric, from Scopus/SciVal)", "type": "research"}, {"code": "11.2.1", "sdg": 11, "metric": "11.2", "metric_title": "Support of arts and heritage", "title": "Public access to buildings", "type": "evidence"}, {"code": "11.2.2", "sdg": 11, "metric": "11.2", "metric_title": "Support of arts and heritage", "title": "Public access to libraries", "type": "evidence"}, {"code": "11.2.3", "sdg": 11, "metric": "11.2", "metric_title": "Support of arts and heritage", "title": "Public access to museums", "type": "evidence"}, {"code": "11.2.4", "sdg": 11, "metric": "11.2", "metric_title": "Support of arts and heritage", "title": "Public access to green spaces", "type": "evidence"}, {"code": "11.2.5", "sdg": 11, "metric": "11.2", "metric_title": "Support of arts and heritage", "title": "Arts and heritage contribution", "type": "evidence"}, {"code": "11.2.6", "sdg": 11, "metric": "11.2", "metric_title": "Support of arts and heritage", "title": "Record and preserve cultural heritage", "type": "evidence"}, {"code": "11.3.1", "sdg": 11, "metric": "11.3", "metric_title": "Expenditure on arts and heritage", "title": "Arts and heritage expenditure", "type": "quantitative"}, {"code": "11.4.1", "sdg": 11, "metric": "11.4", "metric_title": "Sustainable practices", "title": "Sustainable practices targets", "type": "evidence"}, {"code": "11.4.2", "sdg": 11, "metric": "11.4", "metric_title": "Sustainable practices", "title": "Promote sustainable commuting", "type": "evidence"}, {"code": "11.4.3", "sdg": 11, "metric": "11.4", "metric_title": "Sustainable practices", "title": "Allow remote working", "type": "evidence"}, {"code": "11.4.4", "sdg": 11, "metric": "11.4", "metric_title": "Sustainable practices", "title": "Affordable housing for employees", "type": "evidence"}, {"code": "11.4.5", "sdg": 11, "metric": "11.4", "metric_title": "Sustainable practices", "title": "Affordable housing for students", "type": "evidence"}, {"code": "11.4.6", "sdg": 11, "metric": "11.4", "metric_title": "Sustainable practices", "title": "Pedestrian priority on campus", "type": "evidence"}, {"code": "11.4.7", "sdg": 11, "metric": "11.4", "metric_title": "Sustainable practices", "title": "Local authority collaboration regarding planning and development", "type": "evidence"}, {"code": "11.4.8", "sdg": 11, "metric": "11.4", "metric_title": "Sustainable practices", "title": "Planning development: new build standards", "type": "evidence"}, {"code": "11.4.9", "sdg": 11, "metric": "11.4", "metric_title": "Sustainable practices", "title": "Building on brownfield sites", "type": "evidence"}, {"code": "12.1", "sdg": 12, "metric": "12.1", "metric_title": "Research on responsible consumption and production", "title": "Research on responsible consumption and production (bibliometric, from Scopus/SciVal)", "type": "research"}, {"code": "12.2.1", "sdg": 12, "metric": "12.2", "metric_title": "Operational measures", "title": "Ethical sourcing policy", "type": "evidence"}, {"code": "12.2.3", "sdg": 12, "metric": "12.2", "metric_title": "Operational measures", "title": "Policy waste disposal: hazardous materials", "type": "evidence"}, {"code": "12.2.4", "sdg": 12, "metric": "12.2", "metric_title": "Operational measures", "title": "Policy waste disposal: landfill policy", "type": "evidence"}, {"code": "12.2.5", "sdg": 12, "metric": "12.2", "metric_title": "Operational measures", "title": "Policy for minimisation of plastic use", "type": "evidence"}, {"code": "12.2.6", "sdg": 12, "metric": "12.2", "metric_title": "Operational measures", "title": "Policy for minimisation of disposable items", "type": "evidence"}, {"code": "12.2.7", "sdg": 12, "metric": "12.2", "metric_title": "Operational measures", "title": "Disposable policy: extensions to services", "type": "evidence"}, {"code": "12.2.8", "sdg": 12, "metric": "12.2", "metric_title": "Operational measures", "title": "Minimisation policies extended to suppliers", "type": "evidence"}, {"code": "12.3.1", "sdg": 12, "metric": "12.3", "metric_title": "Proportion of recycled waste", "title": "Waste tracking", "type": "evidence"}, {"code": "12.3.2", "sdg": 12, "metric": "12.3", "metric_title": "Proportion of recycled waste", "title": "Proportion of waste recycled", "type": "quantitative"}, {"code": "12.4.1", "sdg": 12, "metric": "12.4", "metric_title": "Publication of a sustainability report", "title": "Publication of a sustainability report", "type": "evidence"}, {"code": "13.1", "sdg": 13, "metric": "13.1", "metric_title": "Research on climate action", "title": "Research on climate action (bibliometric, from Scopus/SciVal)", "type": "research"}, {"code": "13.2.1", "sdg": 13, "metric": "13.2", "metric_title": "Low-carbon energy use", "title": "Low carbon energy tracking", "type": "evidence"}, {"code": "13.2.2", "sdg": 13, "metric": "13.2", "metric_title": "Low-carbon energy use", "title": "Low-carbon energy use", "type": "quantitative"}, {"code": "13.3.1", "sdg": 13, "metric": "13.3", "metric_title": "Environmental education measures", "title": "Local education programmes on climate change", "type": "evidence"}, {"code": "13.3.2", "sdg": 13, "metric": "13.3", "metric_title": "Environmental education measures", "title": "Climate Action Plan, shared", "type": "evidence"}, {"code": "13.3.3", "sdg": 13, "metric": "13.3", "metric_title": "Environmental education measures", "title": "Co-operative planning for climate change disasters", "type": "evidence"}, {"code": "13.3.4", "sdg": 13, "metric": "13.3", "metric_title": "Environmental education measures", "title": "Inform and support government", "type": "evidence"}, {"code": "13.3.5", "sdg": 13, "metric": "13.3", "metric_title": "Environmental education measures", "title": "Environmental education: collaborate with NGO", "type": "evidence"}, {"code": "13.4.1", "sdg": 13, "metric": "13.4", "metric_title": "Commitment to carbon neutral university", "title": "Commitment to carbon neutral university", "type": "evidence"}, {"code": "13.4.2", "sdg": 13, "metric": "13.4", "metric_title": "Commitment to carbon neutral university", "title": "Achieve by date", "type": "evidence"}, {"code": "14.1", "sdg": 14, "metric": "14.1", "metric_title": "Research on life below water", "title": "Research on life below water (bibliometric, from Scopus/SciVal)", "type": "research"}, {"code": "14.2.1", "sdg": 14, "metric": "14.2", "metric_title": "Supporting aquatic ecosystems through education", "title": "Fresh-water ecosystems (community outreach)", "type": "evidence"}, {"code": "14.2.2", "sdg": 14, "metric": "14.2", "metric_title": "Supporting aquatic ecosystems through education", "title": "Sustainable fisheries (community outreach)", "type": "evidence"}, {"code": "14.2.3", "sdg": 14, "metric": "14.2", "metric_title": "Supporting aquatic ecosystems through education", "title": "Overfishing (community outreach)", "type": "evidence"}, {"code": "14.3.1", "sdg": 14, "metric": "14.3", "metric_title": "Supporting aquatic ecosystems through action", "title": "Conservation and sustainable utilisation of the oceans (events)", "type": "evidence"}, {"code": "14.3.2", "sdg": 14, "metric": "14.3", "metric_title": "Supporting aquatic ecosystems through action", "title": "Food from aquatic ecosystems (policies)", "type": "evidence"}, {"code": "14.3.3", "sdg": 14, "metric": "14.3", "metric_title": "Supporting aquatic ecosystems through action", "title": "Maintain ecosystems and their biodiversity (direct work)", "type": "evidence"}, {"code": "14.3.4", "sdg": 14, "metric": "14.3", "metric_title": "Supporting aquatic ecosystems through action", "title": "Technologies towards aquatic ecosystem damage prevention (direct work)", "type": "evidence"}, {"code": "14.4.1", "sdg": 14, "metric": "14.4", "metric_title": "Water sensitive waste disposal", "title": "Water discharge guidelines and standards", "type": "evidence"}, {"code": "14.4.2", "sdg": 14, "metric": "14.4", "metric_title": "Water sensitive waste disposal", "title": "Action plan to reducing plastic waste", "type": "evidence"}, {"code": "14.4.3", "sdg": 14, "metric": "14.4", "metric_title": "Water sensitive waste disposal", "title": "Reducing marine pollution (policy)", "type": "evidence"}, {"code": "14.5.1", "sdg": 14, "metric": "14.5", "metric_title": "Maintaining a local ecosystem", "title": "Minimizing alteration of aquatic ecosystems (plan)", "type": "evidence"}, {"code": "14.5.2", "sdg": 14, "metric": "14.5", "metric_title": "Maintaining a local ecosystem", "title": "Monitoring the health of aquatic ecosystems", "type": "evidence"}, {"code": "14.5.3", "sdg": 14, "metric": "14.5", "metric_title": "Maintaining a local ecosystem", "title": "Programmes towards good aquatic stewardship practices", "type": "evidence"}, {"code": "14.5.4", "sdg": 14, "metric": "14.5", "metric_title": "Maintaining a local ecosystem", "title": "Collaboration for shared aquatic ecosystems", "type": "evidence"}, {"code": "14.5.5", "sdg": 14, "metric": "14.5", "metric_title": "Maintaining a local ecosystem", "title": "Watershed management strategy", "type": "evidence"}, {"code": "15.1", "sdg": 15, "metric": "15.1", "metric_title": "Research on land ecosystems", "title": "Research on land ecosystems (bibliometric, from Scopus/SciVal)", "type": "research"}, {"code": "15.2.1", "sdg": 15, "metric": "15.2", "metric_title": "Supporting land ecosystems through education", "title": "Events about sustainable use of land", "type": "evidence"}, {"code": "15.2.2", "sdg": 15, "metric": "15.2", "metric_title": "Supporting land ecosystems through education", "title": "Sustainably farmed food on campus", "type": "evidence"}, {"code": "15.2.3", "sdg": 15, "metric": "15.2", "metric_title": "Supporting land ecosystems through education", "title": "Maintain and extend current ecosystems' biodiversity", "type": "evidence"}, {"code": "15.2.4", "sdg": 15, "metric": "15.2", "metric_title": "Supporting land ecosystems through education", "title": "Educational programmes on ecosystems", "type": "evidence"}, {"code": "15.2.5", "sdg": 15, "metric": "15.2", "metric_title": "Supporting land ecosystems through education", "title": "Sustainable management of land for agriculture (educational outreach)", "type": "evidence"}, {"code": "15.2.6", "sdg": 15, "metric": "15.2", "metric_title": "Supporting land ecosystems through education", "title": "Sustainable management of land for tourism (educational outreach)", "type": "evidence"}, {"code": "15.3.1", "sdg": 15, "metric": "15.3", "metric_title": "Supporting land ecosystems through action", "title": "Sustainable use, conservation and restoration of land (policy)", "type": "evidence"}, {"code": "15.3.2", "sdg": 15, "metric": "15.3", "metric_title": "Supporting land ecosystems through action", "title": "Monitoring IUCN and other conservation species (policies)", "type": "evidence"}, {"code": "15.3.3", "sdg": 15, "metric": "15.3", "metric_title": "Supporting land ecosystems through action", "title": "Local biodiversity included in planning and development", "type": "evidence"}, {"code": "15.3.4", "sdg": 15, "metric": "15.3", "metric_title": "Supporting land ecosystems through action", "title": "Alien species impact reduction (policies)", "type": "evidence"}, {"code": "15.3.5", "sdg": 15, "metric": "15.3", "metric_title": "Supporting land ecosystems through action", "title": "Collaboration for shared land ecosystems", "type": "evidence"}, {"code": "15.4.1", "sdg": 15, "metric": "15.4", "metric_title": "Land sensitive waste disposal", "title": "Water discharge guidelines and standards", "type": "evidence"}, {"code": "15.4.2", "sdg": 15, "metric": "15.4", "metric_title": "Land sensitive waste disposal", "title": "Policy on plastic waste reduction", "type": "evidence"}, {"code": "15.4.3", "sdg": 15, "metric": "15.4", "metric_title": "Land sensitive waste disposal", "title": "Policy on hazardous waste disposal", "type": "evidence"}, {"code": "16.1", "sdg": 16, "metric": "16.1", "metric_title": "Research on peace and justice", "title": "Research on peace and justice (bibliometric, from Scopus/SciVal)", "type": "research"}, {"code": "16.2.1", "sdg": 16, "metric": "16.2", "metric_title": "University governance measures", "title": "Elected representation", "type": "evidence"}, {"code": "16.2.2", "sdg": 16, "metric": "16.2", "metric_title": "University governance measures", "title": "Students' union", "type": "evidence"}, {"code": "16.2.3", "sdg": 16, "metric": "16.2", "metric_title": "University governance measures", "title": "Identify and engage with local stakeholders", "type": "evidence"}, {"code": "16.2.4", "sdg": 16, "metric": "16.2", "metric_title": "University governance measures", "title": "Participatory bodies for stakeholder engagement", "type": "evidence"}, {"code": "16.2.5", "sdg": 16, "metric": "16.2", "metric_title": "University governance measures", "title": "University principles on corruption and bribery", "type": "evidence"}, {"code": "16.2.6", "sdg": 16, "metric": "16.2", "metric_title": "University governance measures", "title": "Academic freedom policy", "type": "evidence"}, {"code": "16.2.7", "sdg": 16, "metric": "16.2", "metric_title": "University governance measures", "title": "Publish financial data", "type": "evidence"}, {"code": "16.3.1", "sdg": 16, "metric": "16.3", "metric_title": "Working with government", "title": "Provide expert advice to government", "type": "evidence"}, {"code": "16.3.2", "sdg": 16, "metric": "16.3", "metric_title": "Working with government", "title": "Policy- and lawmakers outreach and education", "type": "evidence"}, {"code": "16.3.3", "sdg": 16, "metric": "16.3", "metric_title": "Working with government", "title": "Participation in government research", "type": "evidence"}, {"code": "16.3.4", "sdg": 16, "metric": "16.3", "metric_title": "Working with government", "title": "Neutral platform to discuss issues", "type": "evidence"}, {"code": "16.4.1", "sdg": 16, "metric": "16.4", "metric_title": "Proportion of graduates in law and civil enforcement", "title": "Proportion of graduates in law", "type": "quantitative"}, {"code": "17.1", "sdg": 17, "metric": "17.1", "metric_title": "Research into partnership for the goals", "title": "Research into partnership for the goals (bibliometric, from Scopus/SciVal)", "type": "research"}, {"code": "17.2.1", "sdg": 17, "metric": "17.2", "metric_title": "Relationships to support the goals", "title": "Relationships with regional NGOs and government for SDG policy", "type": "evidence"}, {"code": "17.2.2", "sdg": 17, "metric": "17.2", "metric_title": "Relationships to support the goals", "title": "Cross sectoral dialogue about SDGs", "type": "evidence"}, {"code": "17.2.3", "sdg": 17, "metric": "17.2", "metric_title": "Relationships to support the goals", "title": "International collaboration data gathering for SDG", "type": "evidence"}, {"code": "17.2.4", "sdg": 17, "metric": "17.2", "metric_title": "Relationships to support the goals", "title": "Collaboration for SDG best practice", "type": "evidence"}, {"code": "17.2.5", "sdg": 17, "metric": "17.2", "metric_title": "Relationships to support the goals", "title": "Collaboration with NGOs for SDGs", "type": "evidence"}, {"code": "17.3", "sdg": 17, "metric": "17.3", "metric_title": "Publication of SDG reports", "title": "Publication of SDG reports (one report per SDG: 17.3.1-17.3.17)", "type": "evidence"}, {"code": "17.4.1", "sdg": 17, "metric": "17.4", "metric_title": "Education for the SDGs", "title": "Education for SDGs: commitment to meaningful education", "type": "evidence"}, {"code": "17.4.2", "sdg": 17, "metric": "17.4", "metric_title": "Education for the SDGs", "title": "Education for SDGs: specific courses on sustainability", "type": "evidence"}, {"code": "17.4.3", "sdg": 17, "metric": "17.4", "metric_title": "Education for the SDGs", "title": "Education for SDGs in the wider community", "type": "evidence"}, {"code": "17.4.4", "sdg": 17, "metric": "17.4", "metric_title": "Education for the SDGs", "title": "Sustainability literacy", "type": "evidence"}];
var EMBEDDED_UNITS = [{"name": "คณะนิติศาสตร์", "type": "คณะ"}, {"name": "คณะพาณิชยศาสตร์และการบัญชี", "type": "คณะ"}, {"name": "คณะรัฐศาสตร์", "type": "คณะ"}, {"name": "คณะเศรษฐศาสตร์", "type": "คณะ"}, {"name": "คณะสังคมสงเคราะห์ศาสตร์", "type": "คณะ"}, {"name": "คณะศิลปศาสตร์", "type": "คณะ"}, {"name": "คณะวารสารศาสตร์และสื่อสารมวลชน", "type": "คณะ"}, {"name": "คณะสังคมวิทยาและมานุษยวิทยา", "type": "คณะ"}, {"name": "คณะวิทยาศาสตร์และเทคโนโลยี", "type": "คณะ"}, {"name": "คณะวิศวกรรมศาสตร์", "type": "คณะ"}, {"name": "คณะสถาปัตยกรรมศาสตร์และการผังเมือง", "type": "คณะ"}, {"name": "คณะศิลปกรรมศาสตร์", "type": "คณะ"}, {"name": "คณะแพทยศาสตร์", "type": "คณะ"}, {"name": "คณะสหเวชศาสตร์", "type": "คณะ"}, {"name": "คณะทันตแพทยศาสตร์", "type": "คณะ"}, {"name": "คณะพยาบาลศาสตร์", "type": "คณะ"}, {"name": "คณะสาธารณสุขศาสตร์", "type": "คณะ"}, {"name": "คณะเภสัชศาสตร์", "type": "คณะ"}, {"name": "คณะวิทยาการเรียนรู้และศึกษาศาสตร์", "type": "คณะ"}, {"name": "วิทยาลัยนวัตกรรม", "type": "วิทยาลัย"}, {"name": "วิทยาลัยสหวิทยาการ", "type": "วิทยาลัย"}, {"name": "วิทยาลัยพัฒนศาสตร์ ป๋วย อึ๊งภากรณ์", "type": "วิทยาลัย"}, {"name": "วิทยาลัยแพทยศาสตร์นานาชาติจุฬาภรณ์", "type": "วิทยาลัย"}, {"name": "วิทยาลัยโลกคดีศึกษา", "type": "วิทยาลัย"}, {"name": "วิทยาลัยนานาชาติ ปรีดี พนมยงค์", "type": "วิทยาลัย"}, {"name": "สถาบันเทคโนโลยีนานาชาติสิรินธร", "type": "สถาบัน"}, {"name": "สถาบันไทยคดีศึกษา", "type": "สถาบัน"}, {"name": "สถาบันเอเชียตะวันออกศึกษา", "type": "สถาบัน"}, {"name": "สถาบันภาษา", "type": "สถาบัน"}, {"name": "สถาบันสัญญา ธรรมศักดิ์เพื่อประชาธิปไตย", "type": "สถาบัน"}, {"name": "โรงพยาบาลธรรมศาสตร์เฉลิมพระเกียรติ", "type": "ส่วนงานอื่น"}, {"name": "สำนักหอสมุด", "type": "ส่วนกลาง"}, {"name": "สำนักงานอธิการบดี", "type": "ส่วนกลาง"}, {"name": "กองกิจการนักศึกษา", "type": "ส่วนกลาง"}, {"name": "ศูนย์วิจัยและสนับสนุนเป้าหมายการพัฒนาที่ยั่งยืน (SDG Move) คณะเศรษฐศาสตร์", "type": "หน่วยงานภายในคณะ"}, {"name": "องค์การนักศึกษา มธ.", "type": "องค์กรนักศึกษา"}, {"name": "สภานักศึกษา มธ.", "type": "องค์กรนักศึกษา"}];
var SDG_NAMES = {"1": "No Poverty", "2": "Zero Hunger", "3": "Good Health and Well-being", "4": "Quality Education", "5": "Gender Equality", "6": "Clean Water and Sanitation", "7": "Affordable and Clean Energy", "8": "Decent Work and Economic Growth", "9": "Industry, Innovation and Infrastructure", "10": "Reduced Inequalities", "11": "Sustainable Cities and Communities", "12": "Responsible Consumption and Production", "13": "Climate Action", "14": "Life Below Water", "15": "Life on Land", "16": "Peace, Justice and Strong Institutions", "17": "Partnerships for the Goals"};

/* =================================== HTTP =================================== */

function doGet(e) {
  return json_({ ok: true, app: 'TU THE Impact Mapper', time: new Date().toISOString() });
}

function doPost(e) {
  try {
    var req = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    checkAccess_(req.accessCode);
    switch (req.action) {
      case 'meta': return json_(getMeta_());
      case 'analyze': return json_(analyze_(req));
      case 'save': return json_(save_(req.record || {}, req.recorder || ''));
      case 'recent': return json_(recent_(req.limit || 20));
      default: throw new Error('Unknown action: ' + req.action);
    }
  } catch (err) {
    return json_({ ok: false, error: String(err && err.message || err) });
  }
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function checkAccess_(code) {
  var expected = PropertiesService.getScriptProperties().getProperty('ACCESS_CODE');
  if (expected && String(code || '').trim() !== String(expected).trim()) {
    throw new Error('รหัสทีมไม่ถูกต้อง (ACCESS_CODE)');
  }
}

/* =================================== META =================================== */

function getMeta_() {
  return {
    ok: true,
    sheetUrl: ss_().getUrl(),
    campuses: CAMPUSES,
    unitTypes: UNIT_TYPES,
    statuses: STATUSES,
    units: getUnits_(),
    indicators: getIndicators_(),
    sdgNames: SDG_NAMES
  };
}

function ss_() { return SpreadsheetApp.getActiveSpreadsheet(); }

function getIndicators_() {
  var sh = ss_().getSheetByName(SHEET_INDICATORS);
  if (!sh || sh.getLastRow() < 2) return EMBEDDED_INDICATORS;
  var v = sh.getRange(2, 1, sh.getLastRow() - 1, 6).getValues();
  return v.filter(function (r) { return r[0]; }).map(function (r) {
    return { code: String(r[0]), sdg: Number(r[1]), metric: String(r[2]), metric_title: String(r[3]), title: String(r[4]), type: String(r[5] || 'evidence') };
  });
}

function getUnits_() {
  var sh = ss_().getSheetByName(SHEET_UNITS);
  if (!sh || sh.getLastRow() < 2) return EMBEDDED_UNITS;
  return sh.getRange(2, 1, sh.getLastRow() - 1, 2).getValues()
    .filter(function (r) { return r[0]; })
    .map(function (r) { return { name: String(r[0]).trim(), type: String(r[1] || '').trim() }; });
}

/* ================================== FETCH =================================== */

function sourceType_(url) {
  if (/facebook\.com|fb\.watch|fb\.me/i.test(url)) return 'Facebook';
  if (/instagram\.com/i.test(url)) return 'Instagram';
  if (/youtube\.com|youtu\.be/i.test(url)) return 'YouTube';
  if (/tu\.ac\.th/i.test(url)) return 'เว็บไซต์ มธ.';
  return 'เว็บไซต์อื่น';
}

function fetchPage_(url) {
  var isFb = /facebook\.com|fb\.watch|fb\.me/i.test(url);
  var agents = isFb
    ? ['facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)', 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130 Safari/537.36']
    : ['Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130 Safari/537.36'];
  var best = null;
  for (var i = 0; i < agents.length; i++) {
    try {
      var res = UrlFetchApp.fetch(url, {
        muteHttpExceptions: true, followRedirects: true, validateHttpsCertificates: true,
        headers: { 'User-Agent': agents[i], 'Accept-Language': 'th,en;q=0.8' }
      });
      var page = parseHtml_(res.getContentText(), res.getResponseCode());
      if (!best || page.score > best.score) best = page;
      if (page.score > 800) break;
    } catch (err) {
      if (!best) best = { ok: false, status: 0, error: String(err), title: '', description: '', image: '', published: '', text: '', score: 0 };
    }
  }
  best.isFacebook = isFb;
  // Facebook often serves only its login page: title "Facebook"/"Log in" and no og:description
  var fbWall = isFb && (!best.description || /^(facebook|log in|เข้าสู่ระบบ)/i.test(best.title || '') || /log in|เข้าสู่ระบบ|ลงชื่อเข้าใช้/i.test(best.text.slice(0, 400)) && best.description.length < 40);
  if (fbWall) { best.text = ''; best.title = ''; best.image = ''; best.score = 0; }
  best.thin = best.score < 250;
  return best;
}

function meta_(html, key) {
  var re1 = new RegExp('<meta[^>]+(?:property|name)=["\']' + key + '["\'][^>]*content=["\']([^"\']*)["\']', 'i');
  var re2 = new RegExp('<meta[^>]+content=["\']([^"\']*)["\'][^>]*(?:property|name)=["\']' + key + '["\']', 'i');
  var m = html.match(re1) || html.match(re2);
  return m ? decodeEntities_(m[1]) : '';
}

function decodeEntities_(s) {
  return String(s || '')
    .replace(/&#(\d+);/g, function (_, n) { return String.fromCharCode(Number(n)); })
    .replace(/&#x([0-9a-f]+);/gi, function (_, n) { return String.fromCharCode(parseInt(n, 16)); })
    .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"').replace(/&#039;|&apos;/g, "'");
}

function parseHtml_(html, status) {
  html = html || '';
  var title = meta_(html, 'og:title') || ((html.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1] || '');
  var description = meta_(html, 'og:description') || meta_(html, 'description');
  var image = meta_(html, 'og:image');
  var published = meta_(html, 'article:published_time') || meta_(html, 'og:updated_time') ||
    ((html.match(/"datePublished"\s*:\s*"([^"]+)"/) || [])[1] || '');
  var body = html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ')
    .replace(/<(nav|footer|header)[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<br\s*\/?>|<\/p>|<\/div>|<\/li>|<\/h\d>/gi, '\n')
    .replace(/<[^>]+>/g, ' ');
  var text = decodeEntities_(body).replace(/[ \t\r\f\v]+/g, ' ').replace(/\n\s*\n+/g, '\n').trim();
  if (text.length > 18000) text = text.slice(0, 18000) + ' …[ตัดทอน]';
  title = decodeEntities_(title).trim();
  var loginWall = /log in|เข้าสู่ระบบ|You must log in/i.test(title) && text.length < 3000;
  var score = (loginWall ? 0 : text.length) + description.length * 2;
  return { ok: status >= 200 && status < 400, status: status, title: title, description: description, image: image, published: published, text: loginWall ? '' : text, score: score };
}

/* ================================= ANALYZE ================================== */

function analyze_(req) {
  var url = String(req.url || '').trim();
  var pasted = String(req.pastedText || '').trim();
  if (!url && !pasted) throw new Error('กรุณาใส่ลิงก์หรือข้อความของกิจกรรม');

  var page = url ? fetchPage_(url) : { ok: false, thin: true, title: '', description: '', image: '', published: '', text: '', score: 0 };
  if (page.thin && !pasted) {
    return {
      ok: true, needsText: true, page: page, sourceType: url ? sourceType_(url) : '',
      message: page.isFacebook
        ? 'เฟซบุ๊กไม่เปิดให้อ่านเนื้อหาโพสต์นี้จากภายนอก (อาจต้องล็อกอินหรือเป็นโพสต์ส่วนตัว) กรุณาคัดลอกข้อความโพสต์มาวางในช่อง "ข้อความเพิ่มเติม" แล้วกดวิเคราะห์อีกครั้ง'
        : 'อ่านเนื้อหาจากหน้าเว็บได้น้อยเกินไป กรุณาคัดลอกเนื้อหามาวางในช่อง "ข้อความเพิ่มเติม" แล้วกดวิเคราะห์อีกครั้ง'
    };
  }

  var indicators = getIndicators_();
  var units = getUnits_();
  var result = normalizeResult_(callClaude_(url, page, pasted, indicators, units));

  // validate indicator codes and attach titles
  var byCode = {};
  indicators.forEach(function (it) { byCode[it.code] = it; });
  result.indicators = (result.indicators || []).filter(function (x) { return byCode[x.code]; }).map(function (x) {
    var it = byCode[x.code];
    return { code: x.code, sdg: it.sdg, title: it.title, metric: it.metric, metric_title: it.metric_title, type: it.type, rationale: x.rationale_th || '', strength: x.strength || '' };
  });
  // make sure SDG list covers indicator SDGs
  var sdgSet = {};
  (result.sdgs || []).forEach(function (s) { sdgSet[s.sdg] = s; });
  result.indicators.forEach(function (x) { if (!sdgSet[x.sdg]) { sdgSet[x.sdg] = { sdg: x.sdg, is_primary: false }; } });
  result.sdgs = Object.keys(sdgSet).map(function (k) { return sdgSet[k]; }).sort(function (a, b) { return a.sdg - b.sdg; });

  return {
    ok: true, needsText: false, result: result, sourceType: url ? sourceType_(url) : 'ข้อความที่วาง',
    page: { title: page.title, image: page.image, published: page.published, chars: (page.text || '').length, thin: page.thin },
    duplicates: url ? findByUrl_(url) : []
  };
}

/** Claude sometimes returns arrays/objects as JSON strings — coerce every field to the expected shape. */
function asArray_(v) {
  if (Array.isArray(v)) return v;
  if (v === null || v === undefined || v === '') return [];
  if (typeof v === 'string') {
    var t = v.trim();
    if (t.charAt(0) === '[' || t.charAt(0) === '{') {
      try { var p = JSON.parse(t); return Array.isArray(p) ? p : [p]; } catch (e) {}
    }
    return t.split(/\s*[;\n]\s*/).filter(String);
  }
  return [v];
}
function asBool_(v) { return v === true || v === 'true' || v === 1; }
function normalizeResult_(r) {
  r = r || {};
  r.organizers = asArray_(r.organizers).map(function (o) {
    if (typeof o === 'string') o = { name: o, type: 'คณะ', is_lead: false };
    return { name: String(o.name || '').trim(), type: String(o.type || 'คณะ'), is_lead: asBool_(o.is_lead) };
  }).filter(function (o) { return o.name; });
  if (r.organizers.length && !r.organizers.some(function (o) { return o.is_lead; })) r.organizers[0].is_lead = true;
  r.campus = asArray_(r.campus).map(String).filter(function (c) { return CAMPUSES.indexOf(c) >= 0; });
  r.partners = asArray_(r.partners).map(String);
  r.missing_info = asArray_(r.missing_info).map(String);
  r.sdgs = asArray_(r.sdgs).map(function (s) {
    if (typeof s !== 'object') s = { sdg: s, is_primary: false };
    return { sdg: parseInt(String(s.sdg).replace(/\D/g, ''), 10), is_primary: asBool_(s.is_primary) };
  }).filter(function (s) { return s.sdg >= 1 && s.sdg <= 17; });
  r.indicators = asArray_(r.indicators).map(function (x) {
    if (typeof x !== 'object') x = { code: x };
    return { code: String(x.code || '').trim(), strength: x.strength || '', rationale_th: x.rationale_th || x.rationale || '' };
  });
  var n = r.participants;
  r.participants = (n === null || n === undefined || n === '' || isNaN(Number(n))) ? null : Number(n);
  ['activity_name_th', 'activity_name_en', 'summary_th', 'start_date', 'end_date', 'date_note', 'venue', 'format', 'target_group', 'confidence'].forEach(function (k) {
    r[k] = r[k] === null || r[k] === undefined ? '' : String(r[k]);
  });
  r.is_tu_activity = r.is_tu_activity === undefined ? true : asBool_(r.is_tu_activity);
  return r;
}

function catalogText_(indicators) {
  var lines = [];
  var last = '';
  indicators.forEach(function (it) {
    if (it.type === 'research') return;
    if (it.metric !== last) { lines.push('## ' + it.metric + ' ' + it.metric_title + ' [SDG ' + it.sdg + ']'); last = it.metric; }
    lines.push(it.code + ' | ' + it.title + (it.type === 'quantitative' ? ' (quantitative data metric)' : ''));
  });
  return lines.join('\n');
}

var ANALYSIS_TOOL = {
  name: 'record_activity',
  description: 'Record structured information about one Thammasat University activity and its mapping to THE Sustainability Impact Ratings indicators.',
  input_schema: {
    type: 'object',
    properties: {
      is_tu_activity: { type: 'boolean', description: 'true if the activity is organised or co-organised by Thammasat University or one of its units' },
      activity_name_th: { type: 'string', description: 'Official activity name in Thai as written in the source (or a faithful Thai translation if only English is given)' },
      activity_name_en: { type: 'string', description: 'Activity name in English (translate if needed)' },
      summary_th: { type: 'string', description: 'Formal Thai summary in 2-4 sentences: what was done, for whom, with what result. Facts from the source only.' },
      start_date: { type: 'string', description: 'Activity start date YYYY-MM-DD (Gregorian). Convert Buddhist Era (พ.ศ.) by subtracting 543. Empty string if not stated.' },
      end_date: { type: 'string', description: 'Activity end date YYYY-MM-DD, or empty string if single-day or unknown' },
      date_note: { type: 'string', description: 'How the date was determined, e.g. "ระบุในโพสต์" or "อนุมานจากวันที่โพสต์"' },
      organizers: {
        type: 'array', description: 'All organising units. Use the exact name from the TU unit list when it matches. Include external co-organisers with type ภาคีภายนอก.',
        items: {
          type: 'object',
          properties: {
            name: { type: 'string' },
            type: { type: 'string', enum: UNIT_TYPES },
            is_lead: { type: 'boolean' }
          },
          required: ['name', 'type', 'is_lead']
        }
      },
      campus: { type: 'array', items: { type: 'string', enum: CAMPUSES }, description: 'Thammasat campus(es) where it took place' },
      venue: { type: 'string', description: 'Room/building/place, or empty' },
      format: { type: 'string', enum: ['ออนไซต์', 'ออนไลน์', 'ไฮบริด', 'ไม่ระบุ'] },
      target_group: { type: 'string', description: 'Participants / beneficiaries, in Thai' },
      participants: { type: ['integer', 'null'], description: 'Number of participants if stated, else null' },
      partners: { type: 'array', items: { type: 'string' }, description: 'External partners (government, NGOs, companies, communities, foreign universities)' },
      sdgs: {
        type: 'array', description: 'Relevant SDGs (1-17). Mark exactly one as primary.',
        items: { type: 'object', properties: { sdg: { type: 'integer', minimum: 1, maximum: 17 }, is_primary: { type: 'boolean' } }, required: ['sdg', 'is_primary'] }
      },
      indicators: {
        type: 'array', description: 'THE indicator codes (x.y.z) from the catalogue that this activity could serve as evidence for, strongest first. Usually 1-6.',
        items: {
          type: 'object',
          properties: {
            code: { type: 'string' },
            strength: { type: 'string', enum: ['strong', 'moderate', 'weak'] },
            rationale_th: { type: 'string', description: 'One Thai sentence on why this activity is evidence for the indicator, and what extra evidence THE would need' }
          },
          required: ['code', 'strength', 'rationale_th']
        }
      },
      confidence: { type: 'string', enum: ['สูง', 'กลาง', 'ต่ำ'], description: 'Overall confidence in the extraction and mapping' },
      missing_info: { type: 'array', items: { type: 'string' }, description: 'Information the reviewer should check or add (Thai)' }
    },
    required: ['is_tu_activity', 'activity_name_th', 'activity_name_en', 'summary_th', 'start_date', 'end_date', 'date_note', 'organizers', 'campus', 'venue', 'format', 'target_group', 'participants', 'partners', 'sdgs', 'indicators', 'confidence', 'missing_info']
  }
};

function systemPrompt_(indicators, units) {
  return [
    'You are an analyst at SDG Move, Thammasat University (TU), Thailand, preparing evidence for the Times Higher Education (THE) Sustainability Impact Ratings (formerly THE Impact Rankings).',
    'Read the source material about one activity and record it with the record_activity tool. Always respond by calling record_activity exactly once, with no other text. Write Thai fields in formal Thai.',
    '',
    'Extraction rules:',
    '- Use only facts in the source. Never invent dates, numbers, units or partners; leave empty/null and list them in missing_info.',
    '- Dates: output Gregorian YYYY-MM-DD. Thai years (พ.ศ.) minus 543. If the post gives only a weekday or "วันนี้", infer from the post publication date and say so in date_note.',
    '- One activity can have several organising units; list all and mark the lead unit. Match names to the TU unit list where possible (use the list spelling).',
    '- Units of the central administration (สำนักงานอธิการบดี, กอง..., สำนัก..., ศูนย์ระดับมหาวิทยาลัย) are type ส่วนกลาง.',
    '- Campuses: ท่าพระจันทร์ (Bangkok), รังสิต (Pathum Thani), ลำปาง, พัทยา. Use ออนไลน์ for online-only and นอกมหาวิทยาลัย for activities held in communities, schools, provinces etc.',
    '',
    'Mapping rules (THE methodology):',
    '- Map only to the sub-indicator codes in the catalogue below. Never map to research/bibliometric metrics (x.1.x).',
    '- Prefer evidence-type indicators (policies, practices, outreach, events, partnerships). Use quantitative data metrics only if the activity itself provides that data.',
    '- THE credits actions taken by the university as a body (units, programmes), not by individuals acting privately.',
    '- Typical evidence: community training/events -> 4.3.2/4.3.3/4.3.4 plus the thematic SDG outreach indicator; SDG dialogue with government/NGOs/industry -> 17.2.2; joint work with NGOs -> 17.2.5; teaching the public about SDGs -> 17.4.3; expert advice to government -> 16.3.1; health outreach -> 3.3.2; local farmers -> 2.5.2; climate education for the community -> 13.3.1; heritage/arts -> 11.2.5/11.2.6.',
    '- Be selective: strong = the activity clearly is the kind of evidence the indicator asks for; moderate = partially; weak = only loosely related. Give 1-6 indicators, strongest first.',
    '',
    'TU unit list (name | type):',
    units.map(function (u) { return u.name + ' | ' + u.type; }).join('\n'),
    '',
    'THE indicator catalogue:',
    catalogText_(indicators)
  ].join('\n');
}

function callClaude_(url, page, pasted, indicators, units) {
  var props = PropertiesService.getScriptProperties();
  var key = props.getProperty('ANTHROPIC_API_KEY');
  if (!key) throw new Error('ยังไม่ได้ตั้งค่า ANTHROPIC_API_KEY ใน Script properties');
  var model = props.getProperty('CLAUDE_MODEL') || DEFAULT_MODEL;
  var today = Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd');

  var srcText = [
    'Today (Bangkok): ' + today,
    'Source URL: ' + (url || '(none)'),
    'Source type: ' + (url ? sourceType_(url) : 'pasted text'),
    page.published ? 'Page publication time: ' + page.published : '',
    page.title ? 'Page title: ' + page.title : '',
    page.description ? 'Page description: ' + page.description : '',
    page.text ? '--- Page text ---\n' + page.text : '',
    pasted ? '--- Text pasted by the TU staff member (treat as the source content) ---\n' + pasted.slice(0, 15000) : ''
  ].filter(String).join('\n');

  var content = [{ type: 'text', text: srcText }];
  if (page.image && /^https?:/i.test(page.image)) {
    content.unshift({ type: 'image', source: { type: 'url', url: page.image } });
    content.push({ type: 'text', text: 'The image above is the page/post image (often an event poster). Use it for dates, venue and organisers if the text lacks them.' });
  }

  var payload = {
    model: model,
    max_tokens: 3000,
    system: systemPrompt_(indicators, units),
    tools: [ANALYSIS_TOOL],
    tool_choice: { type: 'auto' },
    messages: [{ role: 'user', content: content }]
  };

  var res = postAnthropic_(key, payload);
  if (res.code === 400 && /tool_choice/.test(res.body)) {   // some models reject tool_choice → fall back to default
    delete payload.tool_choice;
    res = postAnthropic_(key, payload);
  }
  if (res.code === 400 && page.image) {           // image URL could not be fetched → retry without it
    payload.messages[0].content = content.filter(function (c) { return c.type !== 'image'; });
    res = postAnthropic_(key, payload);
  }
  if (res.code !== 200) throw new Error('Claude API error ' + res.code + ': ' + res.body.slice(0, 400));
  var data = JSON.parse(res.body);
  var block = (data.content || []).filter(function (c) { return c.type === 'tool_use'; })[0];
  if (!block) throw new Error('Claude ไม่ได้ส่งผลการวิเคราะห์กลับมา');
  block.input.model = data.model || model;
  return block.input;
}

function postAnthropic_(key, payload) {
  var r = UrlFetchApp.fetch('https://api.anthropic.com/v1/messages', {
    method: 'post', contentType: 'application/json', muteHttpExceptions: true,
    headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01' },
    payload: JSON.stringify(payload)
  });
  return { code: r.getResponseCode(), body: r.getContentText() };
}

/* =================================== SAVE =================================== */

function normUrl_(u) {
  return String(u || '').trim().replace(/[?#].*$/, '').replace(/\/+$/, '').replace(/^https?:\/\/(www\.|m\.|mbasic\.)?/i, '').toLowerCase();
}

function findByUrl_(url) {
  var sh = ss_().getSheetByName(SHEET_ACTIVITIES);
  if (!sh || sh.getLastRow() < 2 || !url) return [];
  var n = normUrl_(url);
  var col = ACTIVITY_HEADERS.indexOf('ลิงก์ต้นทาง') + 1;
  var ids = sh.getRange(2, 1, sh.getLastRow() - 1, 1).getValues();
  var names = sh.getRange(2, 7, sh.getLastRow() - 1, 1).getValues();
  var urls = sh.getRange(2, col, sh.getLastRow() - 1, 1).getValues();
  var out = [];
  for (var i = 0; i < urls.length; i++) {
    if (urls[i][0] && normUrl_(urls[i][0]) === n) out.push({ id: ids[i][0], name: names[i][0] });
  }
  return out;
}

function toDate_(s) {
  if (!s) return '';
  var m = String(s).match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : String(s);
}

function save_(rec, recorder) {
  if (!rec.activity_name_th) throw new Error('กรุณาระบุชื่อกิจกรรม');
  if (!rec.organizers || !rec.organizers.length) throw new Error('กรุณาระบุหน่วยงานผู้จัดอย่างน้อย 1 หน่วยงาน');

  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    ensureSheets_();
    var ss = ss_();
    var now = new Date();
    var id = 'TU-' + Utilities.formatDate(now, TZ, 'yyMMdd-HHmmss') + '-' + Math.floor(Math.random() * 900 + 100);

    var orgs = rec.organizers.filter(function (o) { return o && o.name; });
    var lead = orgs.filter(function (o) { return o.is_lead; })[0] || orgs[0];
    var inds = (rec.indicators || []).filter(function (x) { return x && x.code; });
    var sdgs = (rec.sdgs || []).map(Number).filter(Boolean).sort(function (a, b) { return a - b; });
    var primary = Number(rec.primary_sdg) || (sdgs[0] || '');
    var start = toDate_(rec.start_date);
    var year = start instanceof Date ? start.getFullYear() : '';
    var campus = (rec.campus || []).join('; ');

    var row = [
      id, now, recorder || rec.recorder || '', start, toDate_(rec.end_date), year,
      rec.activity_name_th, rec.activity_name_en || '',
      orgs.map(function (o) { return o.name; }).join('; '), lead ? lead.name : '',
      uniq_(orgs.map(function (o) { return o.type; })).join('; '),
      campus, rec.venue || '', rec.format || '', rec.target_group || '',
      rec.participants === null || rec.participants === undefined || rec.participants === '' ? '' : Number(rec.participants),
      (rec.partners || []).join('; '),
      primary ? 'SDG ' + primary : '',
      sdgs.map(function (s) { return 'SDG ' + s; }).join('; '),
      inds.map(function (x) { return x.code; }).join('; '),
      inds.map(function (x) { return x.code + ' ' + x.title; }).join('\n'),
      inds.map(function (x) { return x.code + ': ' + (x.rationale || ''); }).join('\n'),
      rec.confidence || '', rec.summary_th || '', rec.source_url || '', rec.source_type || '',
      rec.evidence_links || '', STATUSES[0], rec.edited ? 'ใช่' : 'ไม่', rec.notes || ''
    ];
    ss.getSheetByName(SHEET_ACTIVITIES).appendRow(row);

    // long table: one row per (unit × indicator); SDGs without indicators get their own rows
    var long = [];
    var items = inds.map(function (x) { return { sdg: Number(x.sdg), code: x.code, title: x.title }; });
    sdgs.forEach(function (s) {
      if (!items.some(function (x) { return x.sdg === s; })) items.push({ sdg: s, code: '', title: '' });
    });
    if (!items.length) items.push({ sdg: '', code: '', title: '' });
    orgs.forEach(function (o) {
      items.forEach(function (x) {
        long.push([id, start, year, rec.activity_name_th, o.name, o.type || '', o === lead ? 'ใช่' : '', campus,
          x.sdg ? 'SDG ' + x.sdg : '', x.code, x.title, rec.source_url || '', now]);
      });
    });
    var lsh = ss.getSheetByName(SHEET_LONG);
    lsh.getRange(lsh.getLastRow() + 1, 1, long.length, LONG_HEADERS.length).setValues(long);
    return { ok: true, id: id, longRows: long.length, sheetUrl: ss.getUrl() };
  } finally {
    lock.releaseLock();
  }
}

function uniq_(a) { var s = {}; return a.filter(function (x) { if (!x || s[x]) return false; s[x] = 1; return true; }); }

function recent_(limit) {
  var sh = ss_().getSheetByName(SHEET_ACTIVITIES);
  if (!sh || sh.getLastRow() < 2) return { ok: true, items: [] };
  var n = Math.min(limit, sh.getLastRow() - 1);
  var v = sh.getRange(sh.getLastRow() - n + 1, 1, n, ACTIVITY_HEADERS.length).getDisplayValues().reverse();
  return {
    ok: true, items: v.map(function (r) {
      return { id: r[0], savedAt: r[1], recorder: r[2], date: r[3], name: r[6], units: r[8], sdgs: r[18], indicators: r[19], url: r[24], status: r[27] };
    })
  };
}

/* =================================== SETUP ================================== */

/** เรียกครั้งแรกจากเมนู ▶ Run เพื่อสร้าง/ตรวจแท็บและหัวตาราง (เรียกซ้ำได้ ไม่ลบข้อมูล) */
function setup() {
  ensureSheets_();
  var ss = ss_();
  if (ss.getSheetByName(SHEET_INDICATORS).getLastRow() < 2) {
    var ir = EMBEDDED_INDICATORS.map(function (it) { return [it.code, it.sdg, it.metric, it.metric_title, it.title, it.type]; });
    ss.getSheetByName(SHEET_INDICATORS).getRange(2, 1, ir.length, 6).setValues(ir);
  }
  if (ss.getSheetByName(SHEET_UNITS).getLastRow() < 2) {
    var ur = EMBEDDED_UNITS.map(function (u) { return [u.name, u.type]; });
    ss.getSheetByName(SHEET_UNITS).getRange(2, 1, ur.length, 2).setValues(ur);
  }
  writeSummary_();
  Logger.log('Setup complete: ' + ss.getUrl());
}

/** แท็บ Summary: นับจำนวนกิจกรรม (ไม่ซ้ำ) ตาม SDG หน่วยงาน และตัวชี้วัด — อัปเดตอัตโนมัติด้วยสูตร */
function writeSummary_() {
  var ss = ss_();
  var sh = ss.getSheetByName('Summary') || ss.insertSheet('Summary');
  sh.clear();
  sh.getRange('A1').setValue('สรุปจำนวนกิจกรรม (นับไม่ซ้ำตาม Record ID) — คำนวณจากแท็บ Mapping_Long อัตโนมัติ').setFontWeight('bold');
  sh.getRange('A3:B3').setValues([['SDG', 'จำนวนกิจกรรม']]).setFontWeight('bold');
  var rows = [];
  for (var n = 1; n <= 17; n++) rows.push(['SDG ' + n, '=COUNTUNIQUEIFS(Mapping_Long!$A$2:$A,Mapping_Long!$I$2:$I,A' + (n + 3) + ')']);
  sh.getRange(4, 1, 17, 2).setValues(rows);
  sh.getRange('D3').setFormula('=QUERY(UNIQUE({Mapping_Long!E2:E,Mapping_Long!A2:A}),"select Col1, count(Col2) where Col1 is not null group by Col1 order by count(Col2) desc label Col1 \'หน่วยงาน\', count(Col2) \'จำนวนกิจกรรม\'",0)');
  sh.getRange('G3').setFormula('=QUERY(UNIQUE({Mapping_Long!J2:J,Mapping_Long!K2:K,Mapping_Long!A2:A}),"select Col1, Col2, count(Col3) where Col1 is not null group by Col1, Col2 order by count(Col3) desc label Col1 \'รหัสตัวชี้วัด\', Col2 \'ชื่อตัวชี้วัด\', count(Col3) \'จำนวนกิจกรรม\'",0)');
  sh.getRange('D3:I3').setFontWeight('bold');
  sh.setColumnWidth(4, 320); sh.setColumnWidth(8, 360);
}

function ensureSheets_() {
  var ss = ss_();
  ensureSheet_(ss, SHEET_ACTIVITIES, ACTIVITY_HEADERS, true);
  ensureSheet_(ss, SHEET_LONG, LONG_HEADERS, true);
  ensureSheet_(ss, SHEET_INDICATORS, ['รหัสตัวชี้วัด', 'SDG', 'Metric', 'ชื่อ Metric', 'ชื่อตัวชี้วัด', 'ประเภท (evidence/quantitative/research)'], false);
  ensureSheet_(ss, SHEET_UNITS, ['ชื่อหน่วยงาน', 'ประเภทหน่วยงาน'], false);
  var act = ss.getSheetByName(SHEET_ACTIVITIES);
  var stCol = ACTIVITY_HEADERS.indexOf('สถานะการตรวจทาน') + 1;
  act.getRange(2, stCol, act.getMaxRows() - 1, 1).setDataValidation(
    SpreadsheetApp.newDataValidation().requireValueInList(STATUSES, true).setAllowInvalid(true).build());
}

function ensureSheet_(ss, name, headers, filter) {
  var sh = ss.getSheetByName(name) || ss.insertSheet(name);
  var first = sh.getRange(1, 1, 1, headers.length).getValues()[0];
  if (first.join('') === '') {
    sh.getRange(1, 1, 1, headers.length).setValues([headers]).setFontWeight('bold').setBackground('#1f3864').setFontColor('#ffffff').setWrap(true);
    sh.setFrozenRows(1);
  }
  if (filter && !sh.getFilter()) sh.getRange(1, 1, sh.getMaxRows(), headers.length).createFilter();
  return sh;
}
