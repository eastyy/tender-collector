#!/usr/bin/env node

/**
 * 详情页采集脚本
 *
 * 从招标公告详情页获取完整信息
 */

const { chromium } = require('playwright');

const CONFIG = {
  timeout: 30000,
  headless: true
};

/**
 * 采集详情页信息
 * @param {string} url - 详情页URL
 * @param {string} siteName - 网站名称
 * @returns {Promise<Object>} 详情信息
 */
async function collectDetail(url, siteName) {
  const browser = await chromium.launch({ headless: CONFIG.headless });
  const page = await browser.newPage();

  try {
    await page.goto(url, { timeout: CONFIG.timeout, waitUntil: 'networkidle' });
    await page.waitForTimeout(2000);

    const detail = await extractDetail(page, siteName);
    detail.url = url;
    detail.source = siteName;

    return detail;

  } catch (error) {
    return {
      url: url,
      source: siteName,
      error: error.message.substring(0, 100)
    };
  } finally {
    await browser.close();
  }
}

/**
 * 从页面提取详情
 */
async function extractDetail(page, siteName) {
  const detail = {
    title: '',
    buyer: '',
    buyerContact: '',
    buyerPhone: '',
    buyerAddress: '',
    agent: '',
    agentContact: '',
    agentPhone: '',
    budget: '',
    winningAmount: '',
    winningUnit: '',
    publishDate: '',
    deadline: '',
    documents: [],
    content: ''
  };

  try {
    // 获取页面文本用于正则提取
    const pageText = await page.evaluate(() => document.body.innerText);

    // 提取标题
    const titleEl = await page.$('h1, h2, .title, .article-title, [class*="title"]');
    if (titleEl) {
      detail.title = await titleEl.textContent();
      detail.title = detail.title.trim().substring(0, 200);
    }

    // 提取日期 - 优先从文本匹配
    const dateMatch = pageText.match(/发布时间[：:]\s*(\d{4}[-/]\d{2}[-/]\d{2})/);
    if (dateMatch) {
      detail.publishDate = dateMatch[1];
    } else {
      const dateMatch2 = pageText.match(/(\d{4}[-/]\d{2}[-/]\d{2})\s*[一-龥]/);
      if (dateMatch2) detail.publishDate = dateMatch2[1];
    }

    // 提取采购单位 - 多种模式
    const buyerMatch = pageText.match(/采购单位[：:]\s*([^\n\r]{2,50})/);
    if (buyerMatch) {
      detail.buyer = buyerMatch[1].trim();
    } else {
      const buyerMatch2 = pageText.match(/采购人[：:]\s*([^\n\r]{2,50})/);
      if (buyerMatch2) detail.buyer = buyerMatch2[1].trim();
    }

    // 提取代理机构
    const agentMatch = pageText.match(/代理机构[：:]\s*([^\n\r]{2,50})/);
    if (agentMatch) {
      detail.agent = agentMatch[1].trim();
    } else {
      const agentMatch2 = pageText.match(/招标代理[：:]\s*([^\n\r]{2,50})/);
      if (agentMatch2) detail.agent = agentMatch2[1].trim();
    }

    // 提取预算金额 - 匹配各种格式
    const budgetPatterns = [
      /预算金额[：:]\s*([^\n\r]{2,30})/,
      /采购预算[：:]\s*([^\n\r]{2,30})/,
      /项目预算[：:]\s*([^\n\r]{2,30})/,
      /最高限价[：:]\s*([^\n\r]{2,30})/,
      /(?:预算|金额)[：:\s]*[¥￥]?\s*(\d{1,3}(?:,\d{3})*(?:\.\d{2})?)\s*(?:万元|元|万)?/,
    ];
    for (const pattern of budgetPatterns) {
      const match = pageText.match(pattern);
      if (match) {
        detail.budget = match[1].trim();
        if (detail.budget.length < 30) break;
      }
    }

    // 提取中标金额
    const winningPatterns = [
      /中标金额[：:]\s*([^\n\r]{2,30})/,
      /成交金额[：:]\s*([^\n\r]{2,30})/,
      /合同金额[：:]\s*([^\n\r]{2,30})/,
    ];
    for (const pattern of winningPatterns) {
      const match = pageText.match(pattern);
      if (match) {
        detail.winningAmount = match[1].trim();
        break;
      }
    }

    // 提取中标单位
    const unitPatterns = [
      /中标单位[：:]\s*([^\n\r]{2,50})/,
      /成交单位[：:]\s*([^\n\r]{2,50})/,
      /中标人[：:]\s*([^\n\r]{2,50})/,
    ];
    for (const pattern of unitPatterns) {
      const match = pageText.match(pattern);
      if (match) {
        detail.winningUnit = match[1].trim();
        break;
      }
    }

    // 提取联系电话 - 多种格式
    const phonePatterns = [
      /电话[：:]\s*([\d\-]{7,20})/,
      /联系方式[：:]\s*([\d\-]{7,20})/,
      /联系人[：:]\s*([^\n\r]{2,20}?)\s*([\d\-]{7,20})/,
      /手机[：:]\s*([\d]{11})/,
      /(\d{3}[-]?\d{4}[-]?\d{4})/,
      /(\d{3}[-]?\d{8})/,
    ];
    for (const pattern of phonePatterns) {
      const match = pageText.match(pattern);
      if (match) {
        detail.buyerPhone = match[1].trim();
        break;
      }
    }

    // 提取招标文件
    const docLinks = await page.$$eval('a[href*=".pdf"], a[href*=".doc"], a[href*=".docx"]', links => {
      return links.map(l => ({
        name: l.textContent.trim() || '附件',
        url: l.href
      })).filter(l => l.url && (l.url.includes('.pdf') || l.url.includes('.doc') || l.url.includes('.docx')));
    });
    detail.documents = docLinks.slice(0, 5);

    // 提取正文摘要 - 通用选择器
    const contentSelectors = [
      '.article-content', '.detail-content', '.content', '.article-body',
      '.detail_main', '.main_content', '[class*="content"]', '#content'
    ];
    for (const selector of contentSelectors) {
      const contentEl = await page.$(selector);
      if (contentEl) {
        detail.content = await contentEl.textContent();
        detail.content = detail.content.trim().substring(0, 500);
        break;
      }
    }

    // 如果正文还是空的，尝试从页面文本截取
    if (!detail.content && pageText.length > 100) {
      detail.content = pageText.substring(0, 300).trim();
    }

  } catch (error) {
    console.error('   提取详情失败:', error.message);
  }

  return detail;
}

/**
 * 批量采集详情
 */
async function batchCollect(items, siteName, maxCount = 10) {
  const results = [];

  console.log(`📥 开始采集详情页 (最多 ${maxCount} 条)...`);

  const toProcess = items.slice(0, maxCount);

  for (let i = 0; i < toProcess.length; i++) {
    const item = toProcess[i];
    console.log(`   [${i + 1}/${toProcess.length}] ${item.title.substring(0, 50)}...`);

    try {
      const detail = await collectDetail(item.url, siteName);
      results.push(detail);
    } catch (e) {
      console.log(`   ❌ 失败: ${e.message}`);
    }

    // 避免请求过快
    if (i < toProcess.length - 1) {
      await new Promise(r => setTimeout(r, 1000));
    }
  }

  return results;
}

// 如果直接运行此脚本
if (require.main === module) {
  const url = process.argv[2];
  if (!url) {
    console.log('用法: node detail-collector.cjs <详情页URL>');
    process.exit(1);
  }

  collectDetail(url, '测试网站').then(detail => {
    console.log('\n📋 详情信息:\n');
    console.log(JSON.stringify(detail, null, 2));
  });
}

module.exports = { collectDetail, batchCollect };
