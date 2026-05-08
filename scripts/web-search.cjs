#!/usr/bin/env node

/**
 * WebSearch 补充采集脚本
 *
 * 当直接访问网站失败时，通过搜索引擎补充采集招标信息
 */

const { chromium } = require('playwright');

const CONFIG = {
  timeout: 30000,
  headless: true,
  resultsPerSite: 10
};

// 通过WebSearch补充的网站列表
const FALLBACK_SITES = [
  // 省级政府采购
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
  { name: '江西政府采购', domain: 'ccgp-jiangxi.gov.cn' },
  { name: '重庆政府采购', domain: 'ccgp-chongqing.gov.cn' },
  { name: '天津政府采购', domain: 'ccgp-tianjin.gov.cn' },
  { name: '陕西政府采购', domain: 'ccgp-shaanxi.gov.cn' },
  { name: '贵州政府采购', domain: 'ccgp-guizhou.gov.cn' },
  { name: '云南政府采购', domain: 'ccgp-yunnan.gov.cn' },
  { name: '辽宁政府采购', domain: 'ccgp-liaoning.gov.cn' },
  { name: '吉林政府采购', domain: 'ccgp-jilin.gov.cn' },
  { name: '黑龙江政府采购', domain: 'ccgp-heilongjiang.gov.cn' },
  { name: '内蒙古政府采购', domain: 'ccgp-neimenggu.gov.cn' },
  { name: '广西政府采购', domain: 'ccgp-guangxi.gov.cn' },
  { name: '海南政府采购', domain: 'ccgp-hainan.gov.cn' },
  { name: '山西政府采购', domain: 'ccgp-shanxi.gov.cn' },
  { name: '甘肃政府采购', domain: 'ccgp-gansu.gov.cn' },
  { name: '青海政府采购', domain: 'ccgp-qinghai.gov.cn' },
  { name: '宁夏政府采购', domain: 'ccgp-ningxia.gov.cn' },
  { name: '新疆政府采购', domain: 'ccgp-xinjiang.gov.cn' },
  { name: '西藏政府采购', domain: 'ccgp-xizang.gov.cn' },
  { name: '安徽政府采购', domain: 'ccgp-anhui.gov.cn' },
  { name: '湖北政府采购', domain: 'ccgp-hubei.gov.cn' },

  // 国家级平台
  { name: '中国政府采购网', domain: 'ccgp.gov.cn' },
  { name: '中央政府采购网', domain: 'zycg.gov.cn' },
  { name: '军队采购网', domain: 'plap.mil.cn' },

  // 公共资源交易
  { name: '全国公共资源交易平台', domain: 'ggzy.gov.cn' },
  { name: '北京公共资源', domain: 'bjggzy.org.cn' },
  { name: '上海公共资源', domain: 'shggzy.edu.cn' },
  { name: '广州公共资源', domain: 'gzggzy.org.cn' },
  { name: '深圳公共资源', domain: 'szggzy.com' },

  // 央企/国企
  { name: '国家电网电子商城', domain: 'ecp.sgcc.com.cn' },
  { name: '南方电网阳光电子商务', domain: 'bidding.csg.cn' },
  { name: '中国移动采购与招标', domain: 'b2b.10086.cn' },
  { name: '中国石化电子招标', domain: 'sinopec.com' },
  { name: '中国石油招标投标', domain: 'cnpcbidding.com.cn' },
  { name: '中煤招标与采购', domain: 'chinacoal.com' },
];

// 评分配置
const SCORE_CONFIG = {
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
    '公示': -5, '问答': -5, '目录': -10, '清单': -5
  }
};

function scoreTitle(title) {
  let score = 0;
  for (const [k, w] of Object.entries(SCORE_CONFIG.positive)) {
    if (title.includes(k)) score += w;
  }
  for (const [k, w] of Object.entries(SCORE_CONFIG.negative)) {
    if (title.includes(k)) score += w;
  }
  return score;
}

// ========== 主函数 ==========
async function webSearchCollect(keyword, days = 30) {
  console.log('🔍 WebSearch 补充采集');
  console.log(`📋 关键字: ${keyword}`);
  console.log(`📅 时间范围: 近${days}天`);
  console.log(`🌐 网站数量: ${FALLBACK_SITES.length}\n`);

  const results = [];
  const browser = await chromium.launch({
    headless: CONFIG.headless,
    args: ['--ignore-certificate-errors', '--ignore-ssl-errors']
  });

  try {
    const context = await browser.newContext({
      userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
    });

    // 分批处理，每批3个网站
    const batchSize = 3;
    for (let i = 0; i < FALLBACK_SITES.length; i += batchSize) {
      const batch = FALLBACK_SITES.slice(i, i + batchSize);
      const batchNum = Math.floor(i / batchSize) + 1;
      const totalBatches = Math.ceil(FALLBACK_SITES.length / batchSize);

      console.log(`\n📦 第${batchNum}/${totalBatches}批...`);

      const promises = batch.map(site => searchSite(context, site, keyword, days));
      const batchResults = await Promise.allSettled(promises);

      for (const result of batchResults) {
        if (result.status === 'fulfilled' && result.value) {
          results.push(...result.value);
        }
      }

      // 批次间延迟
      if (i + batchSize < FALLBACK_SITES.length) {
        await new Promise(r => setTimeout(r, 2000));
      }
    }

    // 去重
    const unique = deduplicateResults(results);
    console.log(`\n📊 采集结果: ${results.length} 条, 去重后: ${unique.length} 条`);

    return unique;

  } finally {
    await browser.close();
  }
}

// ========== 搜索引擎搜索 ==========
async function searchSite(context, site, keyword, days) {
  const page = await context.newPage();

  try {
    // 构建搜索查询 - 使用Bing搜索site:域名
    const searchQuery = `site:${site.domain} ${keyword} 招标公告 OR 采购公告 OR 中标公告`;
    const searchUrl = `https://www.bing.com/search?q=${encodeURIComponent(searchQuery)}`;

    console.log(`   🔎 ${site.name}...`);

    await page.goto(searchUrl, {
      timeout: CONFIG.timeout,
      waitUntil: 'domcontentloaded'
    });

    await page.waitForTimeout(1500);

    // 提取搜索结果
    const items = await page.$$('li.b_algo');

    const results = [];

    for (const item of items.slice(0, CONFIG.resultsPerSite)) {
      try {
        const titleEl = await item.$('h2 a');
        const title = titleEl ? await titleEl.textContent() : '';
        const url = titleEl ? await titleEl.getAttribute('href') : '';

        if (!title || !url) continue;

        const trimmedTitle = title.trim();

        // 评分过滤
        if (scoreTitle(trimmedTitle) < 5) continue;

        // 提取日期
        let date = new Date().toISOString().split('T')[0];
        const dateEl = await item.$('div.b_attribution');
        if (dateEl) {
          const dateText = await dateEl.textContent();
          const match = dateText.match(/\d{4}[-/]\d{2}[-/]\d{2}/);
          if (match) date = match[0];
        }

        // 检查日期是否符合时间范围
        const itemDate = new Date(date);
        const now = new Date();
        const daysDiff = (now - itemDate) / (1000 * 60 * 60 * 24);
        if (daysDiff > days) continue;

        results.push({
          title: trimmedTitle,
          url: url,
          date: date,
          source: site.name,
          buyer: '',
          amount: ''
        });

      } catch (e) {}
    }

    if (results.length > 0) {
      console.log(`      ✅ 获取 ${results.length} 条`);
    }

    return results;

  } catch (e) {
    console.log(`      ❌ 搜索失败: ${e.message.substring(0, 30)}`);
    return [];
  } finally {
    await page.close();
  }
}

// ========== 去重 ==========
function deduplicateResults(results) {
  const seen = new Set();
  return results.filter(r => {
    const key = r.title.substring(0, 50) + r.date;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

// ========== 命令行入口 ==========
async function main() {
  const args = process.argv.slice(2);
  let keyword = '';
  let days = 30;

  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--keyword' && args[i + 1]) keyword = args[++i];
    else if (args[i] === '--days' && args[i + 1]) days = parseInt(args[++i], 10);
    else if (!args[i].startsWith('--')) keyword = args[i];
  }

  if (!keyword) {
    console.log('用法: node web-search.cjs --keyword "智慧城市" --days 30');
    process.exit(1);
  }

  const results = await webSearchCollect(keyword, days);

  console.log('\n📋 结果预览:');
  results.slice(0, 5).forEach((r, i) => {
    console.log(`   ${i + 1}. ${r.title.substring(0, 50)}...`);
    console.log(`      来源: ${r.source} | 日期: ${r.date}`);
  });

  // 保存结果
  const fs = require('fs');
  const date = new Date().toISOString().split('T')[0];
  fs.writeFileSync(`./web-search-results-${date}.json`, JSON.stringify(results, null, 2));
  console.log(`\n💾 结果已保存: web-search-results-${date}.json`);
}

module.exports = { webSearchCollect };

if (require.main === module) {
  main().catch(console.error);
}