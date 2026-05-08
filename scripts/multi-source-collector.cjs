#!/usr/bin/env node

/**
 * 多源招标信息采集器
 *
 * 从多个公开招标/采购网站并行采集信息
 */

const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');

// 配置
const CONFIG = {
  headless: true,
  timeout: 30000,
  viewport: { width: 1280, height: 720 },
  maxConcurrency: 3
};

// 公开招标网站配置
const PUBLIC_SITES = [
  // ========== 国家级采购平台 ==========
  { name: '中国政府采购网', url: 'https://www.ccgp.gov.cn', search: '/search/?keyword=' },
  { name: '中央政府采购网', url: 'https://www.zycg.gov.cn', search: '/search/' },
  { name: '军队采购网', url: 'https://www.plap.mil.cn', search: '/search/' },

  // ========== 省级政府采购网 ==========
  // 华北
  { name: '北京政府采购', url: 'https://www.ccgp-beijing.gov.cn', search: '/search/?keyword=' },
  { name: '天津政府采购', url: 'https://www.ccgp-tianjin.gov.cn', search: '/search/?keyword=' },
  { name: '河北政府采购', url: 'https://www.ccgp-hebei.gov.cn', search: '/search/?keyword=' },
  { name: '山西政府采购', url: 'https://www.ccgp-shanxi.gov.cn', search: '/search/?keyword=' },
  { name: '内蒙古政府采购', url: 'https://www.ccgp-neimenggu.gov.cn', search: '/search/?keyword=' },

  // 东北
  { name: '辽宁政府采购', url: 'https://www.ccgp-liaoning.gov.cn', search: '/search/?keyword=' },
  { name: '吉林政府采购', url: 'https://www.ccgp-jilin.gov.cn', search: '/search/?keyword=' },
  { name: '黑龙江政府采购', url: 'https://www.ccgp-heilongjiang.gov.cn', search: '/search/?keyword=' },

  // 华东
  { name: '上海政府采购', url: 'https://www.ccgp-shanghai.gov.cn', search: '/search/?keyword=' },
  { name: '江苏政府采购', url: 'https://www.ccgp-jiangsu.gov.cn', search: '/search/?keyword=' },
  { name: '浙江政府采购', url: 'https://www.ccgp-zhejiang.gov.cn', search: '/search/?keyword=' },
  { name: '安徽政府采购', url: 'https://www.ccgp-anhui.gov.cn', search: '/search/?keyword=' },
  { name: '福建政府采购', url: 'https://www.ccgp-fujian.gov.cn', search: '/search/?keyword=' },
  { name: '江西政府采购', url: 'https://www.ccgp-jiangxi.gov.cn', search: '/search/?keyword=' },
  { name: '山东政府采购', url: 'https://www.ccgp-shandong.gov.cn', search: '/search/?keyword=' },

  // 华中
  { name: '河南政府采购', url: 'https://www.ccgp-henan.gov.cn', search: '/search/?keyword=' },
  { name: '湖北政府采购', url: 'https://www.ccgp-hubei.gov.cn', search: '/search/?keyword=' },
  { name: '湖南政府采购', url: 'https://www.ccgp-hunan.gov.cn', search: '/search/?keyword=' },

  // 华南
  { name: '广东政府采购', url: 'https://www.ccgp-guangdong.gov.cn', search: '/search/?keyword=' },
  { name: '广西政府采购', url: 'https://www.ccgp-guangxi.gov.cn', search: '/search/?keyword=' },
  { name: '海南政府采购', url: 'https://www.ccgp-hainan.gov.cn', search: '/search/?keyword=' },

  // 西南
  { name: '重庆政府采购', url: 'https://www.ccgp-chongqing.gov.cn', search: '/search/?keyword=' },
  { name: '四川政府采购', url: 'https://www.ccgp-sichuan.gov.cn', search: '/search/?keyword=' },
  { name: '贵州政府采购', url: 'https://www.ccgp-guizhou.gov.cn', search: '/search/?keyword=' },
  { name: '云南政府采购', url: 'https://www.ccgp-yunnan.gov.cn', search: '/search/?keyword=' },
  { name: '西藏政府采购', url: 'https://www.ccgp-xizang.gov.cn', search: '/search/?keyword=' },

  // 西北
  { name: '陕西政府采购', url: 'https://www.ccgp-shaanxi.gov.cn', search: '/search/?keyword=' },
  { name: '甘肃政府采购', url: 'https://www.ccgp-gansu.gov.cn', search: '/search/?keyword=' },
  { name: '青海政府采购', url: 'https://www.ccgp-qinghai.gov.cn', search: '/search/?keyword=' },
  { name: '宁夏政府采购', url: 'https://www.ccgp-ningxia.gov.cn', search: '/search/?keyword=' },
  { name: '新疆政府采购', url: 'https://www.ccgp-xinjiang.gov.cn', search: '/search/?keyword=' },

  // ========== 公共资源交易中心 ==========
  { name: '全国公共资源交易平台', url: 'https://www.ggzy.gov.cn', search: '/search/?keyword=' },
  { name: '北京公共资源', url: 'https://www.bjggzy.org.cn', search: '/search/?keyword=' },
  { name: '上海公共资源', url: 'https://www.shggzy.edu.cn', search: '/search/?keyword=' },
  { name: '广州公共资源', url: 'https://www.gzggzy.org.cn', search: '/search/?keyword=' },
  { name: '深圳公共资源', url: 'https://www.szggzy.com', search: '/search/?keyword=' },

  // ========== 央企/国企采购平台 ==========
  { name: '国家电网电子商城', url: 'https://ecp.sgcc.com.cn', search: '/search/?keyword=' },
  { name: '南方电网阳光电子商务', url: 'https://www.bidding.csg.cn', search: '/search/?keyword=' },
  { name: '中国南方电网', url: 'https://www.csg.cn', search: '/zhaobiao/' },
  { name: '中国移动采购与招标', url: 'https://b2b.10086.cn', search: '/purchase/', searchType: 'post' },
  { name: '中国联通采购与招标', url: 'https://ltdx.buyout.com.cn', search: '/search/' },
  { name: '中国电信阳光采购', url: 'https://caigou.chinatelecom.com.cn', search: '/search/' },
  { name: '中国石化电子招标', url: 'https://石化.com', search: '/search/' },
  { name: '中国石油招标投标', url: 'https://www.cnpcbidding.com.cn', search: '/search/' },
  { name: '中国建筑采购', url: 'https://www.chinabidding.com.cn', search: '/zb/' },
  { name: '中煤招标与采购', url: 'https://www.chinacoal.com', search: '/zb/' },
  { name: '华能集团招标', url: 'https://www.chng.com.cn', search: '/zb/' },
  { name: '大唐集团招标', url: 'https://www.cdtr.com', search: '/zb/' },
  { name: '国电投招标采购', url: 'https://www.cpism.com', search: '/zb/' },
  { name: '中核集团电子采购', url: 'https://www.cnnc.com.cn', search: '/zb/' },
  { name: '中航工业采购', url: 'https://www.avic-buy.com', search: '/zb/' },
  { name: '中船重工采购', url: 'https://www.csic-buy.com', search: '/zb/' },

  // ========== 行业采购平台 ==========
  { name: '中国招标投标公共服务平台', url: 'https://www.cebpubservice.cn', search: '/search/?keyword=' },
  { name: '中国国际招标网', url: 'https://www.chinabidding.com.cn', search: '/zb/' },
  { name: '采购与招标网', url: 'https://www.zbytb.com', search: '/search/' },
  { name: '招标网', url: 'https://www.bidcenter.com.cn', search: '/search/?kw=' },
  { name: '招标雷达', url: 'https://www.zhaobiaoleida.com', search: '/search/' },
  { name: '乙方宝招标', url: 'https://www.yifangbao.com', search: '/zb/' },
  { name: '阿里巴巴采购批发', url: 'https://s.1688.com', search: '/offers_search?' },
  { name: '慧聪网采购', url: 'https://www.hc360.com', search: '/search/?kw=' },
  { name: '千里马招标网', url: 'https://www.qianlima.com', search: '/search/' },
  { name: '一剑行业招标', url: 'https://www.yijianzhongbiao.com', search: '/search/' },
];

// 命令行参数解析
function parseArgs() {
  const args = process.argv.slice(2);
  const config = {
    keyword: '',
    days: 30,
    test: false,
    sites: 'all'
  };

  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--keyword' && args[i + 1]) {
      config.keyword = args[++i];
    } else if (args[i] === '--days' && args[i + 1]) {
      config.days = parseInt(args[++i], 10);
    } else if (args[i] === '--sites' && args[i + 1]) {
      config.sites = args[++i];
    } else if (args[i] === '--test') {
      config.test = true;
    } else if (!args[i].startsWith('--')) {
      config.keyword = args[i];
    }
  }

  return config;
}

// 结果存储
const results = {
  tenders: [],
  errors: [],
  siteStats: {}
};

// 主采集函数
async function collect(config) {
  console.log('🚀 启动多源招标信息采集器');
  console.log(`📋 关键字: ${config.keyword}`);
  console.log(`📅 时间范围: 近${config.days}天`);
  console.log('');

  const targetSites = config.sites === 'all'
    ? PUBLIC_SITES
    : PUBLIC_SITES.filter(s => config.sites.split(',').includes(s.name));

  console.log(`🌐 将搜索 ${targetSites.length} 个网站`);
  console.log('');

  const browser = await chromium.launch({
    headless: CONFIG.headless,
    args: ['--ignore-certificate-errors', '--disable-web-security']
  });

  try {
    const chunks = [];
    for (let i = 0; i < targetSites.length; i += CONFIG.maxConcurrency) {
      chunks.push(targetSites.slice(i, i + CONFIG.maxConcurrency));
    }

    for (const chunk of chunks) {
      console.log(`📡 搜索批次: ${chunk.map(s => s.name).join(', ')}`);
      await Promise.all(chunk.map(site => searchSite(browser, site, config)));
      console.log('');
    }

    const uniqueTenders = deduplicateTenders(results.tenders);
    console.log(`📊 总计获取: ${results.tenders.length} 条`);
    console.log(`📊 去重后: ${uniqueTenders.length} 条`);
    console.log('');

    console.log('📊 各网站采集统计:');
    for (const [site, count] of Object.entries(results.siteStats)) {
      console.log(`   ${site}: ${count} 条`);
    }
    console.log('');

    console.log('📄 生成报告...');
    const reportPath = generateReport(uniqueTenders, config);
    console.log(`   报告已生成: ${reportPath}`);

  } catch (error) {
    console.error('❌ 采集失败:', error.message);
    results.errors.push(error.message);
  } finally {
    await browser.close();
  }

  return results;
}

// 搜索单个网站
async function searchSite(browser, site, config) {
  const page = await browser.newPage({
    viewport: CONFIG.viewport,
    userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36'
  });

  try {
    const searchUrl = `${site.url}${site.search}${encodeURIComponent(config.keyword)}`;
    await page.goto(searchUrl, { timeout: CONFIG.timeout });
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(2000);

    const items = await extractResults(page, site.name);

    if (items.length > 0) {
      console.log(`   ✅ ${site.name}: 获取 ${items.length} 条`);
      results.tenders.push(...items);
      results.siteStats[site.name] = items.length;
    } else {
      console.log(`   ⚪ ${site.name}: 无结果`);
      results.siteStats[site.name] = 0;
    }

  } catch (error) {
    console.log(`   ❌ ${site.name}: ${error.message}`);
    results.errors.push(`${site.name}: ${error.message}`);
  } finally {
    await page.close();
  }
}

// 从页面提取结果
async function extractResults(page, siteName) {
  const results = [];

  // 选择器优先级
  const selectors = [
    '.notice-item',
    '.result-list li',
    '.search-result li',
    '.newsList li',
    '.list-item',
    '.infolist li',
    '.article-list li',
    '.zwxx-list li',
    '.info-list li',
    '.news-list li',
    '.search-list li',
    '.tender-list li'
  ];

  let items = [];
  for (const selector of selectors) {
    items = await page.$$(selector);
    if (items.length > 0) {
      break;
    }
  }

  // 跳过政策文件/通知类标题关键词
  const skipTitlePatterns = [
    '关于印发', '关于贯彻落实', '工作动态', '通知', '意见',
    '财政部', '国务院办公厅', '国务院关于', '安徽省', '关于公布',
    '关于开展', '关于做好', '关于加强', '关于规范', '手册',
    '管理办法', '实施细则', '工作指南', '实施方案', '解读',
    '置顶', '更多', '栏目', '频道', '首页', '培训', '圆满结束',
    '山西省', '财政厅', '监督', '评审', '改革', '提质增效',
    '规范', '高效', '赋能', '成效', '创新', '高出', '超额',
    '农村', '农业', '采购人', '供应商', '代理机构', '专家',
    '业务', '政策', '学习', '贯彻', '落实', '推进', '加强',
    '关于推动解决', '关于推进', '关于强化', '关于深化'
  ];

  // 必须包含的招标相关关键词（白名单）
  const keepTitlePatterns = [
    '招标公告', '采购公告', '公开招标', '竞争性谈判', '询价采购',
    '单一来源', '中标公告', '成交公告', '结果公告', '采购结果',
    '采购项目', '招标项目', '采购需求', '采购计划', '项目采购',
    '采购合同', '验收公告', '更正公告', '变更公告', '废标公告',
    '招标', '采购', '公告', '中标', '成交', '投标', '开标'
  ];

  for (const item of items) {
    try {
      const titleEl = await item.$('a');
      const title = titleEl ? await titleEl.textContent() : '';
      const url = titleEl ? await titleEl.getAttribute('href') : '';

      if (!title || title.length < 5 || !url || url === '#' || url === '/') {
        continue;
      }

      const trimmedTitle = title.trim();

      // 必须包含招标相关关键词（白名单）
      const hasKeepPattern = keepTitlePatterns.some(p => trimmedTitle.includes(p));

      // 如果不包含任何招标相关关键词，跳过
      if (!hasKeepPattern) {
        continue;
      }

      // 跳过包含政策文件关键词的标题
      const hasSkipPattern = skipTitlePatterns.some(p => trimmedTitle.includes(p));
      if (hasSkipPattern) {
        continue;
      }

      // 提取日期
      let date = new Date().toISOString().split('T')[0];
      const datePatterns = ['.date', '.time', '.t', 'span:first-child', 'span:last-child', 'b', 'em', '[class*="date"]'];
      for (const pattern of datePatterns) {
        const dateEl = await item.$(pattern);
        if (dateEl) {
          const text = await dateEl.textContent();
          if (text && text.match(/\d{4}[-/]\d{2}[-/]\d{2}/)) {
            date = text.trim();
            break;
          }
        }
      }

      // 提取采购人/地区
      const buyerEl = await item.$('.buyer, .purchaser, [class*="buyer"], [class*="company"], p, [class*="region"]');
      const buyer = buyerEl ? (await buyerEl.textContent()).trim() : '';

      // 提取金额
      const amountEl = await item.$('.amount, .price, em, [class*="amount"], [class*="money"]');
      const amount = amountEl ? (await amountEl.textContent()).trim() : '';

      // 构建完整URL
      let fullUrl = url;
      if (url && !url.startsWith('http')) {
        try {
          fullUrl = new URL(url, page.url()).href;
        } catch (e) {
          // 忽略无效URL
        }
      }

      results.push({
        title: trimmedTitle,
        url: fullUrl,
        date: date,
        buyer: buyer,
        amount: amount,
        source: siteName
      });

    } catch (e) {
      // 跳过失败的项
    }
  }

  return results;
}

// 去重
function deduplicateTenders(tenders) {
  const seen = new Set();
  return tenders.filter(t => {
    const key = t.title + t.date;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

// 生成报告
function generateReport(tenders, config) {
  const date = new Date().toISOString().split('T')[0];
  const filename = `tender-report-${date}.md`;
  const filepath = path.join(process.cwd(), filename);

  let content = `# 招标信息采集报告

**采集时间**: ${new Date().toLocaleString('zh-CN')}
**搜索关键字**: ${config.keyword}
**时间范围**: 近${config.days}天
**项目总数**: ${tenders.length}
**数据来源**: ${Object.keys(results.siteStats).length} 个网站

---

## 项目列表

`;

  tenders.forEach((tender, index) => {
    content += `### ${index + 1}. ${tender.title}

| 字段 | 内容 |
|------|------|
| 发布时间 | ${tender.date} |
| 采购人/地区 | ${tender.buyer || '未知'} |
| 金额 | ${tender.amount || '未知'} |
| 来源 | ${tender.source} |

**链接**: ${tender.url}

---
`;
  });

  content += `
## 统计信息

| 指标 | 数值 |
|------|------|
| 项目总数 | ${tenders.length} |
| 有金额信息 | ${tenders.filter(t => t.amount).length} |
| 有采购人信息 | ${tenders.filter(t => t.buyer).length} |
| 数据来源网站数 | ${Object.keys(results.siteStats).length} |

## 各网站采集统计

`;

  for (const [site, count] of Object.entries(results.siteStats)) {
    if (count > 0) {
      content += `- ${site}: ${count} 条\n`;
    }
  }

  content += `
---

*报告由 tender-collector skill 自动生成*
`;

  fs.writeFileSync(filepath, content, 'utf-8');
  return filepath;
}

// 主入口
async function main() {
  const config = parseArgs();

  if (!config.keyword) {
    console.log('使用方法:');
    console.log('  node multi-source-collector.cjs --keyword "智慧城市" --days 30');
    console.log('  node multi-source-collector.cjs --keyword "数据中心" --sites "中国政府采购网,安徽政府采购"');
    console.log('  node multi-source-collector.cjs --test  # 测试模式');
    process.exit(1);
  }

  await collect(config);
}

main().catch(console.error);
