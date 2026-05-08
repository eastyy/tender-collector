#!/usr/bin/env node

/**
 * 招标信息采集器 - v2.4
 *
 * 集成直接访问、WebSearch补充、详情API采集
 * 支持政府网站API获取详情
 */

const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');

// ========== 配置 ==========
const CONFIG = {
  headless: true,
  timeout: 60000,
  maxConcurrency: 3,
  maxDetails: 30,
  searchTimeout: 45000,
  detailTimeout: 30000,
  maxRetries: 2,
  detailConcurrency: 3  // 详情采集并行数
};

// ========== 网站列表 ==========
const DIRECT_SITES = [
  { name: '招标网', url: 'https://www.bidcenter.com.cn', useJs: true },
  { name: '浙江政府采购', url: 'https://www.ccgp-zhejiang.gov.cn', hasApi: true, apiType: 'zhejiang' },
  { name: '安徽政府采购', url: 'https://www.ccgp-anhui.gov.cn', hasApi: true, apiType: 'anhui' },
  { name: '湖北政府采购', url: 'https://www.ccgp-hubei.gov.cn' },
  { name: '中央政府采购网', url: 'https://www.zycg.gov.cn' },
  { name: '军队采购网', url: 'https://www.plap.mil.cn' },
  { name: '全国公共资源交易平台', url: 'https://www.ggzy.gov.cn' },
  { name: '中国国际招标网', url: 'https://www.chinabidding.com.cn' },
  { name: '采购与招标网', url: 'https://www.zbytb.com' },
];

const SEARCH_SITES = [
  { name: '北京政府采购', domain: 'ccgp-beijing.gov.cn' },
  { name: '上海政府采购', domain: 'ccgp-shanghai.gov.cn' },
  { name: '江苏政府采购', domain: 'ccgp-jiangsu.gov.cn' },
  { name: '广东政府采购', domain: 'ccgp-guangdong.gov.cn' },
  { name: '四川政府采购', domain: 'ccgp-sichuan.gov.cn' },
  { name: '河南政府采购', domain: 'ccgp-henan.gov.cn' },
  { name: '湖南政府采购', domain: 'ccgp-hunan.gov.cn' },
  { name: '山东政府采购', domain: 'ccgp-shandong.gov.cn' },
  { name: '河北政府采购', domain: 'ccgp-hebei.gov.cn' },
  { name: '福建政府采购', domain: 'ccgp-fujian.gov.cn' },
  { name: '重庆政府采购', domain: 'ccgp-chongqing.gov.cn' },
  { name: '天津政府采购', domain: 'ccgp-tianjin.gov.cn' },
  { name: '陕西政府采购', domain: 'ccgp-shaanxi.gov.cn' },
  { name: '辽宁政府采购', domain: 'ccgp-liaoning.gov.cn' },
  { name: '黑龙江政府采购', domain: 'ccgp-heilongjiang.gov.cn' },
  { name: '内蒙古政府采购', domain: 'ccgp-neimenggu.gov.cn' },
  { name: '广西政府采购', domain: 'ccgp-guangxi.gov.cn' },
  { name: '海南政府采购', domain: 'ccgp-hainan.gov.cn' },
  { name: '山西政府采购', domain: 'ccgp-shanxi.gov.cn' },
  { name: '甘肃政府采购', domain: 'ccgp-gansu.gov.cn' },
  { name: '青海政府采购', domain: 'ccgp-qinghai.gov.cn' },
  { name: '宁夏政府采购', domain: 'ccgp-ningxia.gov.cn' },
  { name: '新疆政府采购', domain: 'ccgp-xinjiang.gov.cn' },
  { name: '中国政府采购网', domain: 'ccgp.gov.cn' },
  { name: '国家电网电子商城', domain: 'ecp.sgcc.com.cn' },
  { name: '南方电网阳光电子商务', domain: 'bidding.csg.cn' },
  { name: '中国移动采购与招标', domain: 'b2b.10086.cn' },
];

// ========== 评分配置 ==========
const SCORE = {
  positive: {
    '招标公告': 15, '采购公告': 15, '公开招标': 15,
    '竞争性谈判': 12, '询价采购': 12, '单一来源': 10,
    '中标公告': 10, '成交公告': 10, '结果公告': 10,
    '征集公告': 8, '采购项目': 8, '招标项目': 8,
    '招标': 5, '采购': 3
  },
  negative: {
    '关于印发': -15, '关于贯彻落实': -15, '工作动态': -15,
    '通知': -8, '意见': -8, '财政部': -10, '国务院': -10,
    '工作指南': -10, '管理办法': -8, '培训': -5,
    '投诉处理': -3, '行政裁决': -3, '征求意见': -10,
    '目录': -10, '清单': -5, '问答': -5, '公示': -3
  }
};

function scoreTitle(title) {
  let score = 0;
  for (const [k, w] of Object.entries(SCORE.positive)) {
    if (title.includes(k)) score += w;
  }
  for (const [k, w] of Object.entries(SCORE.negative)) {
    if (title.includes(k)) score += w;
  }
  return score;
}

// ========== 全局结果 ==========
const results = { tenders: [], errors: [], webSearchResults: [] };

// ========== 命令行解析 ==========
function parseArgs() {
  const args = process.argv.slice(2);
  const config = { keyword: '', days: 30, sites: 'all', noDetail: false, noWebSearch: false };
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--keyword' && args[i + 1]) config.keyword = args[++i];
    else if (args[i] === '--days' && args[i + 1]) config.days = parseInt(args[++i], 10);
    else if (args[i] === '--sites' && args[i + 1]) config.sites = args[++i];
    else if (args[i] === '--no-detail') config.noDetail = true;
    else if (args[i] === '--no-websearch') config.noWebSearch = true;
    else if (!args[i].startsWith('--')) config.keyword = args[i];
  }
  return config;
}

// ========== 主采集流程 ==========
async function collect(config) {
  console.log('🚀 招标信息采集器 v2.4');
  console.log(`📋 关键字: ${config.keyword} | 时间范围: 近${config.days}天\n`);

  const browser = await chromium.launch({
    headless: CONFIG.headless,
    args: ['--ignore-certificate-errors', '--ignore-ssl-errors']
  });

  try {
    // 阶段1: 直接访问采集
    console.log('📡 第一阶段：直接访问网站采集...\n');
    await collectDirectSites(browser, config);

    // 阶段2: WebSearch补充
    if (!config.noWebSearch) {
      console.log('\n🔍 第二阶段：WebSearch补充采集...\n');
      await collectViaWebSearch(browser, config);
    }

    // 合并与处理
    const all = [...results.tenders, ...results.webSearchResults];
    const validated = validateResults(all, config.keyword);
    const unique = deduplicateTenders(validated);

    console.log(`\n📊 汇总: 直接 ${results.tenders.length} | WebSearch ${results.webSearchResults.length}`);
    console.log(`📊 验证: ${validated.length} | 去重: ${unique.length}`);

    // 统计
    const stats = {};
    for (const t of unique) stats[t.source] = (stats[t.source] || 0) + 1;
    console.log('\n📊 各网站统计:');
    for (const [site, count] of Object.entries(stats)) {
      if (count > 0) console.log(`   ${site}: ${count}`);
    }

    // 阶段3: 详情采集
    if (!config.noDetail && unique.length > 0) {
      console.log('\n📥 第三阶段：采集详情页...\n');
      await collectDetails(browser, unique, config);
    }

    // 生成报告
    const reportPath = generateReport(unique, config);
    console.log(`\n📄 报告已生成: ${reportPath}`);

  } finally {
    await browser.close();
  }
}

// ========== 数据验证 ==========
function validateResults(tenders, keyword) {
  const keywords = keyword.toLowerCase().split(/[\s,，、]+/).filter(k => k.length >= 2);

  if (keywords.length > 0 && keywords[0].length >= 2) {
    const patterns = keywords.map(k => new RegExp(k, 'i'));
    return tenders.filter(t => {
      // 检查标题或URL是否包含关键词
      for (const p of patterns) {
        if (p.test(t.title) || p.test(t.url)) return true;
      }
      // 标题评分足够高也保留
      return scoreTitle(t.title) >= 5;
    });
  }

  return tenders.filter(t => scoreTitle(t.title) >= 5);
}

// ========== 直接访问采集 ==========
async function collectDirectSites(browser, config) {
  const sites = config.sites === 'all'
    ? DIRECT_SITES
    : DIRECT_SITES.filter(s => config.sites.split(',').includes(s.name));

  console.log(`🌐 将搜索 ${sites.length} 个网站\n`);

  for (const site of sites) {
    console.log(`📡 ${site.name}...`);
    try {
      if (site.useJs) {
        await searchWithJs(browser, site, config);
      } else {
        await searchWithUrl(browser, site, config);
      }
    } catch (e) {
      console.log(`   ❌ 错误: ${e.message.substring(0, 50)}`);
      results.errors.push(`${site.name}: ${e.message}`);
    }
    console.log('');
  }
}

// ========== JS交互搜索 ==========
async function searchWithJs(browser, site, config) {
  const page = await browser.newPage();
  try {
    await page.goto(site.url, { timeout: CONFIG.searchTimeout, waitUntil: 'networkidle' });
    await page.waitForTimeout(2000);

    const input = await page.$('#aliSearchInput, input[name="input"], .guanjianci');
    if (!input) { console.log('   ⚪ 未找到搜索框'); return; }

    await input.click();
    await input.fill(config.keyword);
    await page.waitForTimeout(500);

    const btn = await page.$('#sousou, .search_botton, input[type="button"]');
    if (btn) { await btn.click(); await page.waitForTimeout(5000); }
    await page.waitForLoadState('networkidle');

    const items = await extractResults(page, site.name);
    if (items.length > 0) {
      console.log(`   ✅ ${items.length} 条`);
      results.tenders.push(...items);
    } else {
      console.log('   ⚪ 无数据');
    }
  } finally {
    await page.close();
  }
}

// ========== URL搜索 ==========
async function searchWithUrl(browser, site, config) {
  const page = await browser.newPage();
  try {
    const searchUrl = `${site.url}/search/?keyword=${encodeURIComponent(config.keyword)}`;
    await page.goto(searchUrl, { timeout: CONFIG.searchTimeout, waitUntil: 'networkidle' });
    await page.waitForTimeout(2000);

    const items = await extractResults(page, site.name);
    if (items.length > 0) {
      console.log(`   ✅ ${items.length} 条`);
      results.tenders.push(...items);
    } else {
      console.log('   ⚪ 无数据');
    }
  } finally {
    await page.close();
  }
}

// ========== WebSearch补充 ==========
async function collectViaWebSearch(browser, config) {
  const context = await browser.newContext({
    userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
  });

  for (let i = 0; i < SEARCH_SITES.length; i += 3) {
    const batch = SEARCH_SITES.slice(i, i + 3);
    console.log(`   第${Math.floor(i / 3) + 1}/${Math.ceil(SEARCH_SITES.length / 3)}批`);

    const promises = batch.map(s => searchSiteViaBing(context, s, config.keyword, config.days));
    const batchResults = await Promise.allSettled(promises);
    for (const r of batchResults) {
      if (r.status === 'fulfilled' && r.value) results.webSearchResults.push(...r.value);
    }

    if (i + 3 < SEARCH_SITES.length) await new Promise(r => setTimeout(r, 1500));
  }

  await context.close();
}

async function searchSiteViaBing(context, site, keyword, days) {
  const page = await context.newPage();
  try {
    const query = `site:${site.domain} ${keyword} 招标公告 OR 采购公告 OR 中标公告`;
    await page.goto(`https://www.bing.com/search?q=${encodeURIComponent(query)}`, {
      timeout: CONFIG.searchTimeout, waitUntil: 'domcontentloaded'
    });
    await page.waitForTimeout(1500);

    const items = await page.$$('li.b_algo');
    const found = [];

    for (const item of items.slice(0, 5)) {
      try {
        const el = await item.$('h2 a');
        const title = el ? await el.textContent() : '';
        const url = el ? await el.getAttribute('href') : '';
        if (!title || !url || scoreTitle(title.trim()) < 5) continue;

        let date = new Date().toISOString().split('T')[0];
        const dateEl = await item.$('div.b_attribution');
        if (dateEl) {
          const match = (await dateEl.textContent()).match(/\d{4}[-/]\d{2}[-/]\d{2}/);
          if (match) date = match[0];
        }

        const diff = (new Date() - new Date(date)) / 86400000;
        if (diff > days) continue;

        found.push({ title: title.trim(), url, date, source: site.name, buyer: '', amount: '' });
      } catch (e) {}
    }

    if (found.length > 0) console.log(`      ✅ ${site.name}: ${found.length}`);
    return found;
  } catch (e) {
    return [];
  } finally {
    await page.close();
  }
}

// ========== 结果提取 ==========
async function extractResults(page, siteName) {
  const found = [];
  const selectors = [
    '.notice-item', '.article-list li', '.list-item', '.news-list li', '.infolist li',
    '.result-list li', '.tender-item', '.bid-item', '.search-result li', 'ul li'
  ];

  let items = [];
  for (const sel of selectors) {
    items = await page.$$(sel);
    if (items.length > 0) break;
  }

  for (const item of items) {
    try {
      const el = await item.$('a');
      const title = el ? await el.textContent() : '';
      const url = el ? await el.getAttribute('href') : '';
      if (!title || title.length < 5 || !url || url === '#' || url === '/') continue;

      let date = new Date().toISOString().split('T')[0];
      for (const p of ['.date', '.time', 'span', 'b']) {
        const de = await item.$(p);
        if (de) {
          const t = await de.textContent();
          if (t && /\d{4}[-/]\d{2}[-/]\d{2}/.test(t)) { date = t.trim(); break; }
        }
      }

      let fullUrl = url;
      if (url && !url.startsWith('http')) {
        try { fullUrl = new URL(url, page.url()).href; } catch (e) {}
      }

      found.push({ title: title.trim(), url: fullUrl, date, buyer: '', amount: '', source: siteName });
    } catch (e) {}
  }
  return found;
}

// ========== 去重 ==========
function deduplicateTenders(tenders) {
  const seen = new Set();
  return tenders.filter(t => {
    const key = t.title.substring(0, 50) + t.date;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

// ========== 详情采集 (并行) ==========
async function collectDetails(browser, tenders, config) {
  // 优先处理政府网站
  const sorted = [...tenders].sort((a, b) => {
    const aGov = /ccgp-|gov\.cn/.test(a.url);
    const bGov = /ccgp-|gov\.cn/.test(b.url);
    return bGov - aGov;
  });

  const toProcess = sorted.slice(0, CONFIG.maxDetails);
  console.log(`📥 采集 ${toProcess.length} 个详情 (政府网站优先)\n`);

  // 并行处理
  const batchSize = CONFIG.detailConcurrency;
  let successCount = 0;

  for (let i = 0; i < toProcess.length; i += batchSize) {
    const batch = toProcess.slice(i, i + batchSize);
    const batchNum = Math.floor(i / batchSize) + 1;
    const totalBatches = Math.ceil(toProcess.length / batchSize);

    console.log(`   [批次 ${batchNum}/${totalBatches}]`);

    const promises = batch.map(async (t, idx) => {
      const localIdx = i + idx;
      console.log(`   [${localIdx + 1}/${toProcess.length}] ${t.title.substring(0, 35)}...`);

      let detail = null;
      for (let retry = 0; retry <= CONFIG.maxRetries; retry++) {
        try {
          detail = await fetchDetailWithRetry(browser, t.url, retry);
          if (detail && (detail.buyer || detail.budget || detail.content)) break;
        } catch (e) {
          if (retry === CONFIG.maxRetries) console.log(`      ❌ ${e.message.substring(0, 25)}`);
        }
      }

      if (detail) {
        Object.assign(t, detail);
        if (t.buyer && t.buyer !== '未知') {
          console.log(`      🏢 ${t.buyer.substring(0, 22)}`);
        }
        if (t.budget) console.log(`      💰 ${t.budget}`);
        return 1;
      }
      return 0;
    });

    const results = await Promise.all(promises);
    successCount += results.reduce((a, b) => a + b, 0);

    if (i + batchSize < toProcess.length) await new Promise(r => setTimeout(r, 500));
  }

  console.log(`\n   ✅ 详情采集完成: ${successCount}/${toProcess.length} 个项目获取到有效数据`);
}

async function fetchDetailWithRetry(browser, url, retry) {
  // 政府网站API - 按优先级
  if (/ccgp-zhejiang\.gov\.cn/.test(url)) return fetchZhejiangApi(browser, url, retry);
  if (/ccgp-anhui\.gov\.cn/.test(url)) return fetchAnhuiApiWithFallback(browser, url, retry);
  if (/ccgp-hubei\.gov\.cn/.test(url)) return fetchHubeiApi(browser, url, retry);
  if (/zycg\.gov\.cn/.test(url)) return fetchZycgApi(browser, url, retry);
  if (/ccgp-.*\.gov\.cn/.test(url)) return fetchGenericGovSite(browser, url, retry);
  return fetchByBrowserWithRetry(browser, url, retry);
}

// ========== 浙江政府采购API ==========
async function fetchZhejiangApi(browser, url, retry = 0) {
  const page = await browser.newPage();
  let result = null;

  const waitTime = retry === 0 ? 5000 : 8000;

  page.on('response', async resp => {
    if (resp.url().includes('portal/detail') && !resp.url().includes('add-clicks')) {
      try {
        const body = await resp.text();
        if (body.includes('"success":true') && body.includes('"result"')) {
          const json = JSON.parse(body);
          if (json.result?.data) result = json.result.data;
        }
      } catch (e) {}
    }
  });

  try {
    await page.goto(url, { timeout: CONFIG.detailTimeout, waitUntil: 'networkidle' });
    await page.waitForTimeout(waitTime);
  } catch (e) {}

  if (!result) { await page.close(); return null; }

  const detail = parseApiResult(result);
  await page.close();
  return detail;
}

// ========== 安徽政府采购API ==========
async function fetchAnhuiApi(browser, url, retry = 0) {
  const page = await browser.newPage();
  let result = null;

  const waitTime = retry === 0 ? 5000 : 8000;

  // 捕获所有可能的响应，检查是否是JSON格式的详情数据
  page.on('response', async resp => {
    try {
      const respUrl = resp.url();
      // 跳过静态资源和小响应
      if (respUrl.match(/\.(js|css|png|jpg|jpeg|gif|ico|svg)/)) return;
      if (respUrl.includes('add-clicks') || respUrl.includes('click')) return;

      const body = await resp.text();
      // 检查是否是包含详情数据的JSON
      if (body.length > 1000 && body.startsWith('{')) {
        const json = JSON.parse(body);
        // 检查是否有结构化的内容字段
        if (json.result?.data?.content || json.data?.content || json.content) {
          result = json.result?.data || json.data || json;
        }
      }
    } catch (e) {}
  });

  try {
    await page.goto(url, { timeout: CONFIG.detailTimeout, waitUntil: 'networkidle' });
    await page.waitForTimeout(waitTime);
  } catch (e) {}

  if (!result) { await page.close(); return null; }

  const detail = parseApiResult(result);
  await page.close();
  return detail;
}

// ========== 安徽政府采购API (带浏览器回退) ==========
async function fetchAnhuiApiWithFallback(browser, url, retry = 0) {
  // 先尝试API
  const apiResult = await fetchAnhuiApi(browser, url, retry);
  if (apiResult && (apiResult.buyer || apiResult.budget || apiResult.content)) {
    return apiResult;
  }

  // API失败，使用浏览器提取
  return fetchAnhuiBrowserExtract(browser, url, retry);
}

async function fetchAnhuiBrowserExtract(browser, url, retry) {
  const page = await browser.newPage();
  const waitTime = retry === 0 ? 5000 : 8000;

  try {
    await page.goto(url, { timeout: CONFIG.detailTimeout, waitUntil: 'networkidle' });
    await page.waitForTimeout(waitTime);

    const pageText = await page.evaluate(() => document.body.innerText);
    if (pageText.length < 200) return null;

    // 尝试提取标题中的项目名作为buyer
    const titleEl = await page.$('h1, h2, .title, [class*="title"]');
    let buyer = '';
    if (titleEl) {
      const titleText = await titleEl.textContent();
      // 从标题提取：如 "XX单位关于XXX项目的招标公告"
      const buyerMatch = titleText.match(/^([^\s关于]{2,30})/);
      if (buyerMatch) buyer = buyerMatch[1].trim();
    }

    // 尝试API数据作为后备
    let budget = '', phone = '', content = '';
    const apiMatch = pageText.match(/预算金额[：:]\s*([^\n\r]{2,40})/);
    if (apiMatch) budget = apiMatch[1].trim();
    const phoneMatch = pageText.match(/电话[：:]\s*([\d\-]{7,20})/);
    if (phoneMatch) phone = phoneMatch[1].trim();

    // 提取正文
    const contentEl = await page.$('.article-content, .detail-content, [class*="content"], #content');
    if (contentEl) content = (await contentEl.textContent()).trim().substring(0, 300);
    if (!content) content = pageText.substring(0, 300);

    return { buyer, agent: '', budget, winningAmount: '', winningUnit: '', phone, documents: [], content };

  } catch (e) {
    return null;
  } finally {
    await page.close();
  }
}

// ========== 湖北政府采购API ==========
async function fetchHubeiApi(browser, url, retry = 0) {
  const page = await browser.newPage();
  let result = null;

  const waitTime = retry === 0 ? 5000 : 8000;

  page.on('response', async resp => {
    const respUrl = resp.url();
    if ((respUrl.includes('detail') || respUrl.includes('/api/')) && !respUrl.includes('click')) {
      try {
        const body = await resp.text();
        if (body.includes('"success"') && (body.includes('"data"') || body.includes('"content"'))) {
          const json = JSON.parse(body);
          if (json.result?.data) result = json.result.data;
          else if (json.data) result = json.data;
        }
      } catch (e) {}
    }
  });

  try {
    await page.goto(url, { timeout: CONFIG.detailTimeout, waitUntil: 'networkidle' });
    await page.waitForTimeout(waitTime);
  } catch (e) {}

  if (!result) { await page.close(); return null; }

  const detail = parseApiResult(result);
  await page.close();
  return detail;
}

// ========== 中央政府采购网API ==========
async function fetchZycgApi(browser, url, retry = 0) {
  const page = await browser.newPage();
  let result = null;

  const waitTime = retry === 0 ? 5000 : 8000;

  page.on('response', async resp => {
    const respUrl = resp.url();
    if (respUrl.includes('detail') || respUrl.includes('/api/')) {
      try {
        const body = await resp.text();
        if (body.includes('"success"') || body.includes('"result"')) {
          const json = JSON.parse(body);
          if (json.result?.data) result = json.result.data;
          else if (json.data) result = json.data;
        }
      } catch (e) {}
    }
  });

  try {
    await page.goto(url, { timeout: CONFIG.detailTimeout, waitUntil: 'networkidle' });
    await page.waitForTimeout(waitTime);
  } catch (e) {}

  if (!result) { await page.close(); return null; }

  const detail = parseApiResult(result);
  await page.close();
  return detail;
}

// ========== 通用政府网站API ==========
async function fetchGenericGovSite(browser, url, retry = 0) {
  const page = await browser.newPage();
  let result = null;

  const waitTime = retry === 0 ? 5000 : 8000;

  // 尝试捕获任何可能的API响应
  page.on('response', async resp => {
    const respUrl = resp.url();
    // 跳过静态资源
    if (respUrl.match(/\.(js|css|png|jpg|jpeg|gif|ico|svg)/)) return;

    if (respUrl.includes('detail') || respUrl.includes('/api/') || respUrl.includes('getDetail')) {
      try {
        const body = await resp.text();
        if (body.length > 500 && (body.includes('"success"') || body.includes('"data"') || body.includes('"result"'))) {
          const json = JSON.parse(body);
          if (json.result?.data) result = json.result.data;
          else if (json.data) result = json.data;
          else if (json.result) result = json.result;
        }
      } catch (e) {}
    }
  });

  try {
    await page.goto(url, { timeout: CONFIG.detailTimeout, waitUntil: 'networkidle' });
    await page.waitForTimeout(waitTime);
  } catch (e) {}

  if (!result) { await page.close(); return null; }

  const detail = parseApiResult(result);
  await page.close();
  return detail;
}

// ========== 解析API结果 ==========
function parseApiResult(data) {
  const detail = {
    buyer: data.author || data.buyer || '',
    agent: '',
    budget: '',
    winningAmount: '',
    winningUnit: '',
    phone: '',
    email: '',
    documents: [],
    content: ''
  };

  if (!data.content) return detail;

  const text = data.content.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();

  // 预算金额
  for (const p of [
    /计划招标规模\s*(\d+(?:\.\d+)?)\s*万元/i,
    /预算金额[：:]\s*([^\n\r<]{2,40})/i,
    /采购预算[：:]\s*([^\n\r<]{2,40})/i,
    /金额[：:]\s*(\d+(?:\.\d+)?)\s*万元/i,
    /最高限价[：:]\s*([^\n\r<]{2,40})/i,
    /采购需求[：:]\s*([^\n\r<]{2,40})/i
  ]) {
    const m = text.match(p);
    if (m) {
      detail.budget = m[1].trim().replace(/[¥￥,，&nbsp;]/g, '').replace(/\s+/g, '');
      if (!/[万元元]$/.test(detail.budget)) {
        const num = parseFloat(detail.budget.replace(/,/g, ''));
        detail.budget += num >= 10000 ? '万元' : '元';
      }
      break;
    }
  }

  // 代理机构
  for (const p of [
    /代理机构[：:]\s*([^\n\r<]{2,50})/i,
    /招标代理[：:]\s*([^\n\r<]{2,50})/i,
    /采购代理机构[：:]\s*([^\n\r<]{2,50})/i,
    /代理公司[：:]\s*([^\n\r<]{2,50})/i
  ]) {
    const m = text.match(p);
    if (m) { detail.agent = m[1].trim(); break; }
  }

  // 中标单位
  for (const p of [
    /中标单位[：:]\s*([^\n\r<]{2,50})/i,
    /成交单位[：:]\s*([^\n\r<]{2,50})/i,
    /中标供应商[：:]\s*([^\n\r<]{2,50})/i,
    /供应商[：:]\s*([^\n\r<]{2,50})/i
  ]) {
    const m = text.match(p);
    if (m) { detail.winningUnit = m[1].trim(); break; }
  }

  // 电话
  for (const p of [/电话[：:]\s*([\d\-]{7,20})/, /联系[电话\s]*[：:]\s*([\d\-]{7,20})/]) {
    const m = text.match(p);
    if (m) { detail.phone = m[1].trim(); break; }
  }

  // 邮箱
  const emailMatch = text.match(/[Ee]-?[mM]ail[：:]\s*([a-zA-Z0-9_.+-]+@[a-zA-Z0-9-]+\.[a-zA-Z0-9-.]+)/);
  if (emailMatch) detail.email = emailMatch[1].trim().toLowerCase();

  // 清理正文
  let clean = text
    .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\{[^}]*\}/g, ' ')
    .replace(/\bth,td\b/gi, ' ')
    .replace(/\.[a-z][a-z0-9_-]*/gi, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  detail.content = clean.substring(0, 300);
  return detail;
}

// ========== 通用浏览器采集 (带重试和多版本尝试) ==========
async function fetchByBrowserWithRetry(browser, url, retry = 0) {
  const waitTime = retry === 0 ? 3000 : 6000;

  // bidcenter需要尝试打印版
  if (/bidcenter\.com\.cn/.test(url)) {
    return fetchBidcenterDetail(browser, url, retry);
  }

  // 其他网站直接访问
  return fetchGenericDetail(browser, url, retry, waitTime);
}

// ========== bidcenter详情采集 ==========
async function fetchBidcenterDetail(browser, url, retry) {
  // 尝试打印版
  const printUrl = url.replace('.html', '-print.html').replace('/news-', '/print/news-');
  const page = await browser.newPage();

  try {
    // 先尝试打印版
    await page.goto(printUrl, {
      timeout: CONFIG.detailTimeout,
      waitUntil: 'networkidle',
      args: ['--ignore-certificate-errors']
    });
    await page.waitForTimeout(waitTime);

    const pageText = await page.evaluate(() => document.body.innerText);

    // 如果打印版也被拦截或内容太少，尝试主站
    if (pageText.includes('验证') || pageText.length < 200) {
      await page.goto(url, {
        timeout: CONFIG.detailTimeout,
        waitUntil: 'networkidle',
        args: ['--ignore-certificate-errors']
      });
      await page.waitForTimeout(waitTime);
    }

    return extractDetailFromText(page, await page.evaluate(() => document.body.innerText), url);

  } catch (e) {
    // 最后尝试移动版
    try {
      const mobileUrl = url.replace('www.bidcenter', 'm.bidcenter');
      await page.goto(mobileUrl, { timeout: CONFIG.detailTimeout, waitUntil: 'networkidle' });
      await page.waitForTimeout(waitTime);
      return extractDetailFromText(page, await page.evaluate(() => document.body.innerText), url);
    } catch (e2) {
      return null;
    }
  } finally {
    await page.close();
  }
}

// ========== 通用详情页采集 ==========
async function fetchGenericDetail(browser, url, retry, waitTime) {
  const page = await browser.newPage();

  try {
    await page.goto(url, {
      timeout: CONFIG.detailTimeout,
      waitUntil: 'networkidle',
      args: ['--ignore-certificate-errors']
    });
    await page.waitForTimeout(waitTime);

    const pageText = await page.evaluate(() => document.body.innerText);

    // 检查是否被拦截
    if (pageText.includes('验证') || pageText.includes('请滑动') || pageText.includes('点击验证')) {
      console.log(`      ⚠️ WAF验证中...`);
      await page.waitForTimeout(5000);
      const newText = await page.evaluate(() => document.body.innerText);
      if (newText.includes('验证')) return null; // 仍被拦截则放弃
    }

    if (pageText.length < 200 || pageText.includes('正在加载')) return null;

    return extractDetailFromText(page, pageText, url);

  } catch (e) {
    return null;
  } finally {
    await page.close();
  }
}

// ========== 从页面文本提取详情 ==========
async function extractDetailFromText(page, pageText, url) {
  const detail = {
    buyer: '', agent: '', budget: '', winningAmount: '', winningUnit: '', phone: '', email: '', documents: [], content: ''
  };

  // 提取字段 - 多种模式
  const buyerPatterns = [
    /采购单位[：:]\s*([^\n\r]{2,50})/,
    /采购人[：:]\s*([^\n\r]{2,50})/,
    /招标人[：:]\s*([^\n\r]{2,50})/,
    /建设单位[：:]\s*([^\n\r]{2,50})/,
    /委托单位[：:]\s*([^\n\r]{2,50})/,
    /项目单位[：:]\s*([^\n\r]{2,50})/,
    /业主[：:]\s*([^\n\r]{2,50})/,
    /受托单位[：:]\s*([^\n\r]{2,50})/,
    /项目联系人[：:]\s*([^\n\r]{2,50})/,
    /联系单位[：:]\s*([^\n\r]{2,50})/
  ];
  for (const p of buyerPatterns) {
    const m = pageText.match(p);
    if (m) { detail.buyer = m[1].trim(); break; }
  }

  const agentPatterns = [
    /代理机构[：:]\s*([^\n\r]{2,50})/,
    /招标代理[：:]\s*([^\n\r]{2,50})/,
    /代理公司[：:]\s*([^\n\r]{2,50})/,
    /招标机构[：:]\s*([^\n\r]{2,50})/,
    /采购代理机构[：:]\s*([^\n\r]{2,50})/,
    /招标代理公司[：:]\s*([^\n\r]{2,50})/,
    /代理[机构\s公司][：:]\s*([^\n\r]{2,50})/
  ];
  for (const p of agentPatterns) {
    const m = pageText.match(p);
    if (m) { detail.agent = m[1].trim(); break; }
  }

  // 预算金额 - 多种格式
  const budgetPatterns = [
    /预算金额[：:]\s*([^\n\r<]{2,40})/,
    /采购预算[：:]\s*([^\n\r<]{2,40})/,
    /项目预算[：:]\s*([^\n\r<]{2,40})/,
    /招标控制价[：:]\s*([^\n\r<]{2,40})/,
    /最高限价[：:]\s*([^\n\r<]{2,40})/,
    /总投资[：:]\s*([^\n\r<]{2,40})/,
    /项目金额[：:]\s*([^\n\r<]{2,40})/,
    /采购需求[：:]\s*([^\n\r<]{2,40})/,
    /(?:预算|金额)[：:]\s*[¥￥]?\s*(\d+(?:\.\d+)?(?:,\d{3})*(?:\.\d+)?)\s*(?:万元|万|元)?/
  ];
  for (const p of budgetPatterns) {
    const m = pageText.match(p);
    if (m) {
      detail.budget = m[1].trim().replace(/[¥￥,，&nbsp;]/g, '').replace(/\s+/g, '');
      // 自动补充单位
      if (/^\d{1,8}(?:\.\d+)?$/.test(detail.budget)) {
        const num = parseFloat(detail.budget.replace(/,/g, ''));
        detail.budget += num >= 10000 ? '万元' : '元';
      }
      break;
    }
  }

  const unitPatterns = [
    /中标单位[：:]\s*([^\n\r]{2,50})/,
    /成交单位[：:]\s*([^\n\r]{2,50})/,
    /中标人[：:]\s*([^\n\r]{2,50})/,
    /供应商[：:]\s*([^\n\r]{2,50})/,
    /中标供应商[：:]\s*([^\n\r]{2,50})/,
    /中标候选人[：:]\s*([^\n\r]{2,50})/,
    /成交供应商[：:]\s*([^\n\r]{2,50})/,
    /中标[结果人][：:]\s*([^\n\r]{2,50})/
  ];
  for (const p of unitPatterns) {
    const m = pageText.match(p);
    if (m) { detail.winningUnit = m[1].trim(); break; }
  }

  const phonePatterns = [
    /电话[：:]\s*([\d\-]{7,20})/,
    /联系方式[：:]\s*([\d\-]{7,20})/,
    /联系[电话\s]*[：:]\s*([\d\-]{7,20})/,
    /手机[：:]\s*([\d]{11})/,
    /联系人[：:]\s*[^\n\r]{2,15}\s*([\d\-]{7,20})/
  ];
  for (const p of phonePatterns) {
    const m = pageText.match(p);
    if (m) { detail.phone = m[1].trim(); break; }
  }

  // 邮箱
  const emailPatterns = [
    /[Ee]-?[mM]ail[：:]\s*([a-zA-Z0-9_.+-]+@[a-zA-Z0-9-]+\.[a-zA-Z0-9-.]+)/,
    /邮箱[：:]\s*([a-zA-Z0-9_.+-]+@[a-zA-Z0-9-]+\.[a-zA-Z0-9-.]+)/,
    /电子邮件[：:]\s*([a-zA-Z0-9_.+-]+@[a-zA-Z0-9-]+\.[a-zA-Z0-9-.]+)/
  ];
  for (const p of emailPatterns) {
    const m = pageText.match(p);
    if (m) { detail.email = m[1].trim().toLowerCase(); break; }
  }

  // 文档 - 更全面的选择器
  try {
    detail.documents = await page.$$eval('a[href*=".pdf"], a[href*=".doc"], a[href*=".docx"], a[href*=".xls"], a[href*=".xlsx"]', links =>
      links.map(l => {
        const href = l.href || '';
        const text = l.textContent.trim() || '附件';
        if (href.includes('.pdf') || href.includes('.doc') || href.includes('.docx') || href.includes('.xls') || href.includes('.xlsx')) {
          return { name: text, url: href };
        }
        return null;
      }).filter(l => l !== null).slice(0, 10)
    );
  } catch (e) {}

  // 正文 - 更多选择器
  const contentSelectors = [
    '.article-content', '.detail-content', '.content', '#content',
    '[class*="content"]', '.article-body', '.detail_main', '.main_content',
    '.news-content', '.tender-content', '.bid-content', '.article_box',
    '.info-content', '.notice-content', '.info_box', '.news_box',
    '.detail_info', '.article_detail'
  ];
  for (const sel of contentSelectors) {
    const el = await page.$(sel);
    if (el) {
      detail.content = (await el.textContent()).trim().substring(0, 300);
      break;
    }
  }
  if (!detail.content) detail.content = pageText.substring(0, 300);

  return detail;
}

// ========== 报告生成 ==========
function generateReport(tenders, config) {
  const date = new Date().toISOString().split('T')[0];
  const filepath = path.join(process.cwd(), `tender-report-${date}.md`);

  // 统计
  const total = tenders.length;
  const withBuyer = tenders.filter(t => t.buyer && t.buyer !== '未知').length;
  const withBudget = tenders.filter(t => t.budget && t.budget !== '未知').length;
  const withAgent = tenders.filter(t => t.agent && t.agent !== '未知').length;
  const withPhone = tenders.filter(t => t.phone && t.phone !== '未知').length;
  const withEmail = tenders.filter(t => t.email && t.email !== '未知').length;
  const withDocs = tenders.filter(t => t.documents?.length > 0).length;
  const withContent = tenders.filter(t => t.content && t.content.length > 50).length;
  const totalDocs = tenders.reduce((sum, t) => sum + (t.documents?.length || 0), 0);

  // 来源统计
  const sourceStats = {};
  for (const t of tenders) sourceStats[t.source] = (sourceStats[t.source] || 0) + 1;
  const topSources = Object.entries(sourceStats).sort((a, b) => b[1] - a[1]);

  // 日期分布
  const dateStats = {};
  for (const t of tenders) {
    const d = t.date || '未知';
    dateStats[d] = (dateStats[d] || 0) + 1;
  }
  const topDates = Object.entries(dateStats).sort((a, b) => b[1] - a[1]).slice(0, 7);

  // 计算完整度
  const completeness = total > 0 ? Math.round(((withBuyer + withBudget + withAgent + withPhone + withEmail) / (total * 5)) * 100) : 0;

  let content = `# 📊 招标信息采集报告

> **采集时间**: ${new Date().toLocaleString('zh-CN')}
> **关键字**: ${config.keyword} | **范围**: 近${config.days}天

---

## 📈 采集概况

| 指标 | 数值 | 完整度 |
|------|------|--------|
| 📋 采集项目 | **${total}** 个 | - |
| 🏢 采购单位 | ${withBuyer} 个 | ${Math.round((withBuyer/total)*100)}% |
| 💰 预算金额 | ${withBudget} 个 | ${Math.round((withBudget/total)*100)}% |
| 📋 代理机构 | ${withAgent} 个 | ${Math.round((withAgent/total)*100)}% |
| 📞 联系电话 | ${withPhone} 个 | ${Math.round((withPhone/total)*100)}% |
| 📧 电子邮箱 | ${withEmail} 个 | ${Math.round((withEmail/total)*100)}% |
| 📎 附件文档 | ${withDocs} 个(${totalDocs}份) | ${Math.round((withDocs/total)*100)}% |
| 📝 项目摘要 | ${withContent} 个 | ${Math.round((withContent/total)*100)}% |
| **数据完整度** | - | **${completeness}%** |

### 📅 发布日期分布
${topDates.map(([d, c]) => `| ${d} | ${c} 个 |`).join('\n')}
|:------|--------|

### 🌐 来源分布
${topSources.map(([s, c]) => `| ${s} | ${c} 个 |`).join('\n')}
|:------|--------|

---

## 📋 项目详情

`;

  tenders.forEach((t, i) => {
    const fields = [];
    fields.push({ icon: '📅', label: '发布时间', value: t.date });
    if (t.source) fields.push({ icon: '🌐', label: '来源', value: t.source });
    if (t.buyer && t.buyer !== '未知') fields.push({ icon: '🏢', label: '采购单位', value: t.buyer });
    if (t.agent && t.agent !== '未知') fields.push({ icon: '📋', label: '代理机构', value: t.agent });
    if (t.budget && t.budget !== '未知') fields.push({ icon: '💰', label: '预算金额', value: t.budget });
    if (t.winningAmount && t.winningAmount !== '未知') fields.push({ icon: '✅', label: '中标金额', value: t.winningAmount });
    if (t.winningUnit && t.winningUnit !== '未知') fields.push({ icon: '🏭', label: '中标单位', value: t.winningUnit });
    if (t.phone && t.phone !== '未知') fields.push({ icon: '📞', label: '联系电话', value: t.phone });
    if (t.email && t.email !== '未知') fields.push({ icon: '📧', label: '电子邮箱', value: t.email });

    const fieldRows = fields.map(f => `| ${f.icon} ${f.label} | ${f.value} |`).join('\n');

    content += `### ${i + 1}. ${t.title}

${fieldRows}

🔗 [查看详情](${t.url})

`;

    if (t.documents?.length > 0) {
      content += `📎 **附件文档** (${t.documents.length}个):\n`;
      t.documents.slice(0, 5).forEach(d => content += `- [${d.name}](${d.url})\n`);
      if (t.documents.length > 5) content += `- ...还有${t.documents.length - 5}个文件\n`;
      content += '\n';
    }

    if (t.content) {
      content += `> ${t.content.substring(0, 200)}...\n\n`;
    }

    content += `---\n\n`;
  });

  content += `\n---\n*🤖 报告由 tender-collector skill v2.5 自动生成 | ${new Date().toLocaleString('zh-CN')}*\n`;
  fs.writeFileSync(filepath, content, 'utf-8');
  return filepath;
}

// ========== 入口 ==========
async function main() {
  const config = parseArgs();
  if (!config.keyword) {
    console.log('用法: node collector.cjs --keyword "智慧城市" --days 30 [--no-detail] [--no-websearch]');
    process.exit(1);
  }
  await collect(config);
}

main().catch(console.error);