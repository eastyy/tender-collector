/**
 * 政府采购网搜索模块
 *
 * 从中国政府采购网及省级政采网搜索详细信息
 */

const CONFIG = {
  timeout: 30000,
  // 公开招标/采购网站列表
  sites: [
    // 国家级
    { name: '中国政府采购网', baseUrl: 'https://www.ccgp.gov.cn', searchPath: '/search/' },
    { name: '中央政府采购网', baseUrl: 'https://www.zycg.gov.cn', searchPath: '/search/' },
    { name: '军队采购网', baseUrl: 'https://www.plap.mil.cn', searchPath: '/search/' },
    { name: '中国招标投标公共服务平台', baseUrl: 'https://www.cebpubservice.cn', searchPath: '/search/' },

    // 省级政府采购网
    { name: '北京政府采购', baseUrl: 'https://www.ccgp-beijing.gov.cn', searchPath: '/search/' },
    { name: '上海政府采购', baseUrl: 'https://www.ccgp-shanghai.gov.cn', searchPath: '/search/' },
    { name: '广东政府采购', baseUrl: 'https://www.ccgp-guangdong.gov.cn', searchPath: '/search/' },
    { name: '浙江政府采购', baseUrl: 'https://www.ccgp-zhejiang.gov.cn', searchPath: '/search/' },
    { name: '江苏政府采购', baseUrl: 'https://www.ccgp-jiangsu.gov.cn', searchPath: '/search/' },
    { name: '四川政府采购', baseUrl: 'https://www.ccgp-sichuan.gov.cn', searchPath: '/search/' },
    { name: '湖北政府采购', baseUrl: 'https://www.ccgp-hubei.gov.cn', searchPath: '/search/' },
    { name: '湖南政府采购', baseUrl: 'https://www.ccgp-hunan.gov.cn', searchPath: '/search/' },
    { name: '河南政府采购', baseUrl: 'https://www.ccgp-henan.gov.cn', searchPath: '/search/' },
    { name: '河北政府采购', baseUrl: 'https://www.ccgp-hebei.gov.cn', searchPath: '/search/' },
    { name: '山东政府采购', baseUrl: 'https://www.ccgp-shandong.gov.cn', searchPath: '/search/' },
    { name: '安徽政府采购', baseUrl: 'https://www.ccgp-anhui.gov.cn', searchPath: '/search/' },
    { name: '福建政府采购', baseUrl: 'https://www.ccgp-fujian.gov.cn', searchPath: '/search/' },
    { name: '江西政府采购', baseUrl: 'https://www.ccgp-jiangxi.gov.cn', searchPath: '/search/' },
    { name: '山西政府采购', baseUrl: 'https://www.ccgp-shanxi.gov.cn', searchPath: '/search/' },
    { name: '陕西政府采购', baseUrl: 'https://www.ccgp-shaanxi.gov.cn', searchPath: '/search/' },
    { name: '甘肃政府采购', baseUrl: 'https://www.ccgp-gansu.gov.cn', searchPath: '/search/' },
    { name: '青海政府采购', baseUrl: 'https://www.ccgp-qinghai.gov.cn', searchPath: '/search/' },
    { name: '内蒙古政府采购', baseUrl: 'https://www.ccgp-neimenggu.gov.cn', searchPath: '/search/' },
    { name: '黑龙江政府采购', baseUrl: 'https://www.ccgp-heilongjiang.gov.cn', searchPath: '/search/' },
    { name: '吉林政府采购', baseUrl: 'https://www.ccgp-jilin.gov.cn', searchPath: '/search/' },
    { name: '辽宁政府采购', baseUrl: 'https://www.ccgp-liaoning.gov.cn', searchPath: '/search/' },
    { name: '重庆政府采购', baseUrl: 'https://www.ccgp-chongqing.gov.cn', searchPath: '/search/' },
    { name: '天津政府采购', baseUrl: 'https://www.ccgp-tianjin.gov.cn', searchPath: '/search/' },
    { name: '云南政府采购', baseUrl: 'https://www.ccgp-yunnan.gov.cn', searchPath: '/search/' },
    { name: '贵州政府采购', baseUrl: 'https://www.ccgp-guizhou.gov.cn', searchPath: '/search/' },
    { name: '广西政府采购', baseUrl: 'https://www.ccgp-guangxi.gov.cn', searchPath: '/search/' },
    { name: '海南政府采购', baseUrl: 'https://www.ccgp-hainan.gov.cn', searchPath: '/search/' },
    { name: '宁夏政府采购', baseUrl: 'https://www.ccgp-ningxia.gov.cn', searchPath: '/search/' },
    { name: '新疆政府采购', baseUrl: 'https://www.ccgp-xinjiang.gov.cn', searchPath: '/search/' },
    { name: '西藏政府采购', baseUrl: 'https://www.ccgp-xizang.gov.cn', searchPath: '/search/' },

    // 公共资源交易中心
    { name: '全国公共资源交易平台', baseUrl: 'https://www.ggzy.gov.cn', searchPath: '/search/' },
    { name: '北京公共资源', baseUrl: 'https://www.bjggzy.org.cn', searchPath: '/search/' },
    { name: '上海公共资源', baseUrl: 'https://www.shggzy.edu.cn', searchPath: '/search/' },
    { name: '广东公共资源', baseUrl: 'https://www.gdzwfw.gov.cn', searchPath: '/search/' },

    // 央企采购平台
    { name: '中国石化采购平台', baseUrl: 'https://elogchina.sinopec.com', searchPath: '/search/' },
    { name: '中国建筑采购平台', baseUrl: 'https:// procure.ChinaStateconstruction.com', searchPath: '/search/' },
    { name: '国家电网电子商城', baseUrl: 'https://ecp.sgcc.com.cn', searchPath: '/search/' },
    { name: '南方电网阳光电子商务', baseUrl: 'https://www.bidding.csg.cn', searchPath: '/search/' },
    { name: '中国移动采购与招标', baseUrl: 'https://b2b.10086.cn', searchPath: '/search/' },
    { name: '中国联通采购与招标', baseUrl: 'https://ltdx.buyout.com.cn', searchPath: '/search/' },
    { name: '中国电信阳光采招', baseUrl: 'https://caigou.chinatelecom.com.cn', searchPath: '/search/' },
  ]
};

/**
 * 根据采购人搜索政采信息
 * @param {Page} page - Playwright page 对象
 * @param {string} buyer - 采购人名称
 * @returns {Promise<Object|null>} 详细信息
 */
async function searchByBuyer(page, buyer) {
  if (!buyer) return null;

  console.log(`   搜索采购人: ${buyer}`);

  // 依次尝试各政采网站
  for (const site of CONFIG.sites) {
    try {
      const result = await searchSite(page, site, buyer);
      if (result && result.detail) {
        return result;
      }
    } catch (e) {
      // 继续尝试下一个网站
    }
  }

  return null;
}

/**
 * 搜索单个政采网站
 */
async function searchSite(page, site, keyword) {
  console.log(`   尝试: ${site.name}`);

  const searchUrl = `${site.baseUrl}${site.searchPath}?keyword=${encodeURIComponent(keyword)}`;

  try {
    await page.goto(searchUrl, {
      timeout: CONFIG.timeout,
      waitUntil: 'networkidle'
    });

    // 检查是否有搜索结果
    const hasResults = await page.$('.result-list, .search-results, .list-item');
    if (!hasResults) {
      console.log(`   ${site.name}: 无搜索结果`);
      return null;
    }

    // 提取第一个结果详情
    const firstResult = await page.$('.result-item:first-child, .list-item:first-child, .search-results li:first-child');
    if (!firstResult) return null;

    const detail = await extractGovernmentDetail(page, site);

    return {
      site: site.name,
      url: page.url(),
      detail
    };

  } catch (error) {
    console.error(`   ${site.name} 搜索失败:`, error.message);
    return null;
  }
}

/**
 * 从政采网提取详细信息
 */
async function extractGovernmentDetail(page, site) {
  const detail = {
    projectName: '',
    buyerName: '',
    buyerCode: '',
    contactPerson: '',
    contactPhone: '',
    contactAddress: '',
    publishedDate: '',
    deadline: '',
    budget: '',
    winningAmount: '',
    winningUnit: '',
    documents: [],
    fullText: ''
  };

  try {
    // 提取项目名称
    detail.projectName = await page.$eval('h1.title, .project-title, .article-title', el => el.textContent.trim()).catch(() => '');

    // 提取采购人信息
    const buyerInfo = await page.$$eval('.buyer-info li, .info-item', items => {
      return items.map(item => item.textContent.trim());
    });

    for (const info of buyerInfo) {
      if (info.includes('采购人')) {
        detail.buyerName = info.replace(/采购人[：:]/, '').trim();
      }
      if (info.includes('联系人')) {
        detail.contactPerson = info.replace(/联系人[：:]/, '').trim();
      }
      if (info.includes('电话')) {
        detail.contactPhone = info.replace(/电话[：:]/, '').trim();
      }
      if (info.includes('地址')) {
        detail.contactAddress = info.replace(/地址[：:]/, '').trim();
      }
    }

    // 提取金额
    detail.budget = await page.$eval('.budget-amount, .amount', el => el.textContent.trim()).catch(() => '');
    detail.winningAmount = await page.$eval('.winning-amount, .中标金额', el => el.textContent.trim()).catch(() => '');

    // 提取日期
    detail.publishedDate = await page.$eval('.publish-date, .date', el => el.textContent.trim()).catch(() => '');
    detail.deadline = await page.$eval('.deadline, .报名截止', el => el.textContent.trim()).catch(() => '');

    // 提取招标文件链接
    const docLinks = await page.$$eval('a[href*=".pdf"], a[href*=".doc"], a:has-text("附件")', links => {
      return links.map(l => ({
        name: l.textContent.trim() || '附件',
        url: l.href
      }));
    });
    detail.documents = docLinks;

    // 提取完整正文（用于摘要）
    detail.fullText = await page.$eval('.article-content, .detail-content', el => el.textContent.trim()).catch(() => '');
    if (detail.fullText) {
      detail.fullText = detail.fullText.substring(0, 1000);
    }

  } catch (error) {
    console.error('   提取详情失败:', error.message);
  }

  return detail;
}

/**
 * 搜索多个关键词（扩展搜索）
 */
async function expandSearch(page, keywords) {
  const allResults = [];

  for (const keyword of keywords) {
    const result = await searchByBuyer(page, keyword);
    if (result) {
      allResults.push(result);
    }
  }

  return allResults;
}

/**
 * 获取招标文件列表
 */
async function getDocuments(page, detailUrl) {
  const documents = [];

  try {
    await page.goto(detailUrl, { timeout: CONFIG.timeout });
    await page.waitForLoadState('networkidle');

    // 查找附件区域
    const attachSection = await page.$('.attachments, .attach-list, #attachments');
    if (attachSection) {
      const links = await attachSection.$$eval('a', links => {
        return links.map(l => ({
          name: l.textContent.trim(),
          url: l.href,
          type: l.href.split('.').pop().toLowerCase()
        }));
      });

      documents.push(...links.filter(l => ['pdf', 'doc', 'docx', 'xls', 'xlsx'].includes(l.type)));
    }

    // 查找正文中的链接
    const bodyLinks = await page.$$eval('.article-content a[href]', links => {
      return links
        .filter(l => l.href.match(/\.(pdf|doc|docx|xls|xlsx)$/i))
        .map(l => ({
          name: l.textContent.trim() || '附件',
          url: l.href,
          type: l.href.split('.').pop().toLowerCase()
        }));
    });

    documents.push(...bodyLinks);

  } catch (error) {
    console.error('   获取文档列表失败:', error.message);
  }

  return documents;
}

/**
 * 按地区筛选政采信息
 */
async function searchByRegion(page, region, keyword) {
  const regionUrls = {
    '北京': 'https://www.ccgp.gov.cn/beijing',
    '上海': 'https://www.ccgp.gov.cn/shanghai',
    '广东': 'https://www.ccgp.gov.cn/guangdong',
    '浙江': 'https://www.ccgp.gov.cn/zhejiang',
    '江苏': 'https://www.ccgp.gov.cn/jiangsu',
    '四川': 'https://www.ccgp.gov.cn/sichuan',
    '湖北': 'https://www.ccgp.gov.cn/hubei',
    '全国': 'https://www.ccgp.gov.cn'
  };

  const baseUrl = regionUrls[region] || regionUrls['全国'];
  const searchUrl = `${baseUrl}/search/?keyword=${encodeURIComponent(keyword)}`;

  try {
    await page.goto(searchUrl, { timeout: CONFIG.timeout });
    await page.waitForLoadState('networkidle');

    const results = await page.$$eval('.result-item, .list-item', items => {
      return items.map(item => {
        const titleEl = item.querySelector('a');
        return {
          title: titleEl ? titleEl.textContent.trim() : '',
          url: titleEl ? titleEl.href : ''
        };
      }).filter(r => r.title);
    });

    return results;

  } catch (error) {
    console.error(`   地区搜索失败:`, error.message);
    return [];
  }
}

module.exports = {
  searchByBuyer,
  searchByRegion,
  expandSearch,
  getDocuments,
  CONFIG
};
