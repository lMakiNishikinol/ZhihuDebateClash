import { chromium } from 'playwright';
const b = await chromium.launch({ channel: 'chrome' });
const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
await p.goto('http://127.0.0.1:5199/topic/demo', { waitUntil: 'networkidle' });
await p.waitForTimeout(1500);

const dump = async (tag) => {
  const rows = await p.$$eval('svg[aria-label="全局观点罗盘"] path.sector, svg[aria-label="全局观点罗盘"] path', (els) =>
    els.map((el) => ({
      label: el.querySelector('title')?.textContent ?? '',
      active: el.getAttribute('data-active'),
      current: el.getAttribute('aria-current'),
      d: el.getAttribute('d').slice(0, 40),
    })),
  );
  console.log(`--- ${tag}: ${rows.length} sectors, active=${rows.filter((r) => r.active).length}`);
  rows.forEach((r, i) => console.log(' ', i, r.active ? 'ACTIVE' : '     ', r.label));
  return rows;
};
await dump('初始');

const paths = await p.$$('svg[aria-label="全局观点罗盘"] path');
for (let i = 0; i < paths.length; i++) {
  await p.goto('http://127.0.0.1:5199/topic/demo', { waitUntil: 'networkidle' });
  await p.waitForTimeout(600);
  const ps = await p.$$('svg[aria-label="全局观点罗盘"] path');
  const label = await ps[i].evaluate((el) => el.querySelector('title')?.textContent);
  await ps[i].click({ force: true });
  await p.waitForTimeout(900);
  const rows = await dump(`点了第 ${i} 个「${label}」`);
  const acts = rows.filter((r) => r.active).map((r) => r.label);
  console.log('   => 高亮:', acts.length, JSON.stringify(acts));
  console.log('   => URL:', p.url());
}
await b.close();
