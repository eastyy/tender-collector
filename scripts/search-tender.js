/**
 * 招标网搜索模块 (bidcenter.com.cn)
 *
 * 从招标网搜索招标信息
 */

const CONFIG = {
  timeout: 30000,
  retryCount: 3,
  retryDelay: 2000,
  baseUrl: 'https://www.bidcenter.com.cn'
};

/**
 * 搜索招标网
 * @param {Page} page - Playwright page 对象
 * @param {Object} config - 搜索配置
 * @param {string} config.keyword - 搜索关键字
 * @param {number} config.days - 时间范围（天）
 * @returns {Promise<Array>} 搜索结果数组
 */
async function searchBidcenter(page, config) {
  const results = [];
  const { keyword, days } = config;

  // 计算日期范围
  const endDate = new Date();
  const startDate = new Date();
  startDate.setDate(startDate.getDate() - days);

  const startStr = startDate.toISOString().split('T')[0];
  const endStr = endDate.toISOString().split('T')[0];

  console.log(`   搜索范围: ${startStr} ~ ${endStr}`);

  try {
    // 构建搜索 URL
    const searchUrl = buildSearchUrl(keyword, startStr, endStr);
    console.log(`   URL: ${searchUrl}`);

    await page.goto(searchUrl, {
      timeout: CONFIG.timeout,
      waitUntil: 'networkidle'
    });

    // 等待搜索结果加载
    await page.waitForTimeout(2000);

    // 提取结果
    const items = await extractResults(page);
    results.push(...items);

    // 处理分页（如果需要）
    const hasNextPage = await checkNextPage(page);
    if (hasNextPage && results.length < 100) {
      console.log('   正在加载更多结果...');
      await page.click('.next-page, .pagination-next, a:has-text("下一页")', { timeout: 5000 }).catch(() => {});
      await page.waitForTimeout(1000);
      const moreItems = await extractResults(page);
      results.push(...moreItems);
    }

  } catch (error) {
    console.error('   招标网搜索出错:', error.message);
  }

  return results;
}

/**
 * 构建搜索 URL
 */
function buildSearchUrl(keyword, startDate, endDate) {
  // bidcenter.com.cn 搜索 URL
  return `${CONFIG.baseUrl}/search/?kw=${encodeURIComponent(keyword)}`;
}

/**
 * 从页面提取结果
 */
async function extractResults(page) {
  const results = [];

  // 尝试多种选择器
  const selectors = [
    '.result-list li',
    '.search-result li',
    '.list-item',
    '.newsList li',
    'div.boxlist li',
    'ul li'
  ];

  let items = [];
  for (const selector of selectors) {
    items = await page.$$(selector);
    if (items.length > 0) {
      console.log(`   使用选择器: ${selector}`);
      break;
    }
  }

  for (const item of items) {
    try {
      const result = {
        title: '',
        url: '',
        date: '',
        buyer: '',
        summary: '',
        amount: '',
        source: '招标网(bidcenter.com.cn)'
      };

      // 提取标题和链接
      const titleEl = await item.$('a');
      if (titleEl) {
        result.title = await titleEl.textContent();
        result.title = result.title.trim();
        result.url = await titleEl.getAttribute('href');
      }

      // 提取日期
      const dateEl = await item.$('.date, .time, .t, [class*="date"]');
      if (dateEl) {
        result.date = await dateEl.textContent();
        result.date = normalizeDate(result.date.trim());
      }

      // 提取采购人
      const buyerEl = await item.$('.buyer, .purchaser, .g, [class*="buyer"], [class*="company"]');
      if (buyerEl) {
        result.buyer = await buyerEl.textContent();
        result.buyer = result.buyer.trim().replace(/^采购人[：:]/, '');
      }

      // 提取摘要
      const summaryEl = await item.$('.summary, .desc, .intro, [class*="desc"]');
      if (summaryEl) {
        result.summary = await summaryEl.textContent();
        result.summary = result.summary.trim().substring(0, 500);
      }

      // 提取金额
      const amountEl = await item.$('.amount, .price, [class*="amount"]');
      if (amountEl) {
        result.amount = await amountEl.textContent();
        result.amount = result.amount.trim();
      }

      if (result.title) {
        results.push(result);
      }

    } catch (e) {
      // 跳过解析失败的项
    }
  }

  return results;
}

/**
 * 标准化日期格式
 */
function normalizeDate(dateStr) {
  if (!dateStr) return new Date().toISOString().split('T')[0];

  // 处理相对日期
  const now = new Date();
  if (dateStr.includes('今天')) {
    return now.toISOString().split('T')[0];
  }
  if (dateStr.includes('昨天')) {
    now.setDate(now.getDate() - 1);
    return now.toISOString().split('T')[0];
  }
  if (dateStr.includes('天前')) {
    const days = parseInt(dateStr.match(/(\d+)天前/)[1], 10);
    now.setDate(now.getDate() - days);
    return now.toISOString().split('T')[0];
  }

  // 尝试解析标准日期格式
  const date = new Date(dateStr);
  if (!isNaN(date.getTime())) {
    return date.toISOString().split('T')[0];
  }

  return dateStr;
}

/**
 * 检查是否有下一页
 */
async function checkNextPage(page) {
  const nextBtn = await page.$('.next, .next-page, .pagination-next, a:has-text("下一页")');
  if (!nextBtn) return false;

  const disabled = await nextBtn.getAttribute('class');
  return !disabled || !disabled.includes('disabled');
}

/**
 * 获取详情页信息
 */
async function getDetail(page, url) {
  try {
    await page.goto(url, { timeout: CONFIG.timeout });
    await page.waitForLoadState('networkidle');

    const detail = {
      title: '',
      buyer: '',
      contact: '',
      phone: '',
      address: '',
      amount: '',
      documents: []
    };

    // 提取详情信息（根据实际页面结构调整）
    detail.title = await page.$eval('h1.title, .project-title', el => el.textContent.trim()).catch(() => '');
    detail.buyer = await page.$eval('.buyer-name, .purchaser', el => el.textContent.trim()).catch(() => '');
    detail.contact = await page.$eval('.contact-person, .contact', el => el.textContent.trim()).catch(() => '');
    detail.phone = await page.$eval('.phone, .tel', el => el.textContent.trim()).catch(() => '');
    detail.address = await page.$eval('.address, .location', el => el.textContent.trim()).catch(() => '');
    detail.amount = await page.$eval('.budget, .amount', el => el.textContent.trim()).catch(() => '');

    // 提取文档链接
    const docLinks = await page.$$eval('a[href$=".pdf"], a[href$=".doc"], a[href$=".docx"]', links => {
      return links.map(l => ({
        name: l.textContent.trim() || '文档',
        url: l.href
      }));
    });
    detail.documents = docLinks;

    return detail;

  } catch (error) {
    console.error('   获取详情失败:', error.message);
    return null;
  }
}

module.exports = {
  searchBidcenter,
  getDetail
};
