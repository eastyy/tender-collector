#!/usr/bin/env node

/**
 * 网站可用性检测脚本 v2
 *
 * 测试各招标网站的连接状态，支持HTTP/HTTPS自动切换
 */

const { chromium } = require('playwright');

const CONFIG = {
  timeout: 15000,
  headless: true
};

// 全部待检测网站
const ALL_SITES = [
  // ========== 省级政府采购网 ==========
  { name: '北京政府采购', domain: 'ccgp-beijing.gov.cn' },
  { name: '天津政府采购', domain: 'ccgp-tianjin.gov.cn' },
  { name: '河北政府采购', domain: 'ccgp-hebei.gov.cn' },
  { name: '山西政府采购', domain: 'ccgp-shanxi.gov.cn' },
  { name: '内蒙古政府采购', domain: 'ccgp-neimenggu.gov.cn' },
  { name: '辽宁政府采购', domain: 'ccgp-liaoning.gov.cn' },
  { name: '吉林政府采购', domain: 'ccgp-jilin.gov.cn' },
  { name: '黑龙江政府采购', domain: 'ccgp-heilongjiang.gov.cn' },
  { name: '上海政府采购', domain: 'ccgp-shanghai.gov.cn' },
  { name: '江苏政府采购', domain: 'ccgp-jiangsu.gov.cn' },
  { name: '浙江政府采购', domain: 'ccgp-zhejiang.gov.cn' },
  { name: '安徽政府采购', domain: 'ccgp-anhui.gov.cn' },
  { name: '福建政府采购', domain: 'ccgp-fujian.gov.cn' },
  { name: '江西政府采购', domain: 'ccgp-jiangxi.gov.cn' },
  { name: '山东政府采购', domain: 'ccgp-shandong.gov.cn' },
  { name: '河南政府采购', domain: 'ccgp-henan.gov.cn' },
  { name: '湖北政府采购', domain: 'ccgp-hubei.gov.cn' },
  { name: '湖南政府采购', domain: 'ccgp-hunan.gov.cn' },
  { name: '广东政府采购', domain: 'ccgp-guangdong.gov.cn' },
  { name: '广西政府采购', domain: 'ccgp-guangxi.gov.cn' },
  { name: '海南政府采购', domain: 'ccgp-hainan.gov.cn' },
  { name: '重庆政府采购', domain: 'ccgp-chongqing.gov.cn' },
  { name: '四川政府采购', domain: 'ccgp-sichuan.gov.cn' },
  { name: '贵州政府采购', domain: 'ccgp-guizhou.gov.cn' },
  { name: '云南政府采购', domain: 'ccgp-yunnan.gov.cn' },
  { name: '西藏政府采购', domain: 'ccgp-xizang.gov.cn' },
  { name: '陕西政府采购', domain: 'ccgp-shaanxi.gov.cn' },
  { name: '甘肃政府采购', domain: 'ccgp-gansu.gov.cn' },
  { name: '青海政府采购', domain: 'ccgp-qinghai.gov.cn' },
  { name: '宁夏政府采购', domain: 'ccgp-ningxia.gov.cn' },
  { name: '新疆政府采购', domain: 'ccgp-xinjiang.gov.cn' },

  // ========== 国家级平台 ==========
  { name: '中国政府采购网', domain: 'ccgp.gov.cn' },
  { name: '中央政府采购网', domain: 'zycg.gov.cn' },
  { name: '军队采购网', domain: 'plap.mil.cn' },

  // ========== 公共资源交易 ==========
  { name: '全国公共资源交易平台', domain: 'ggzy.gov.cn' },
  { name: '北京公共资源', domain: 'bjggzy.org.cn' },
  { name: '上海公共资源', domain: 'shggzy.edu.cn' },
  { name: '广州公共资源', domain: 'gzggzy.org.cn' },
  { name: '深圳公共资源', domain: 'szggzy.com' },

  // ========== 行业平台 ==========
  { name: '中国招标投标公共服务平台', domain: 'cebpubservice.cn' },
  { name: '中国国际招标网', domain: 'chinabidding.com.cn' },
  { name: '招标网', domain: 'bidcenter.com.cn' },
  { name: '采购与招标网', domain: 'zbytb.com' },
  { name: '千里马招标网', domain: 'qianlima.com' },

  // ========== 央企/国企 ==========
  { name: '国家电网电子商城', domain: 'ecp.sgcc.com.cn' },
  { name: '南方电网阳光电子商务', domain: 'bidding.csg.cn' },
  { name: '中国移动采购与招标', domain: 'b2b.10086.cn' },
  { name: '中国石化电子招标', domain: '.sinopec.com' },
  { name: '中国石油招标投标', domain: 'cnpcbidding.com.cn' },
  { name: '中煤招标与采购', domain: 'chinacoal.com' },
];

const results = {
  available: [],
  unavailable: []
};

async function testSite(browser, site) {
  const page = await browser.newPage();
  const protocols = ['https', 'http'];
  let workingUrl = null;

  for (const protocol of protocols) {
    const url = `${protocol}://${site.domain}`;
    try {
      const response = await page.goto(url, {
        timeout: CONFIG.timeout,
        waitUntil: 'domcontentloaded'
      });

      const status = response ? response.status() : 0;

      if (status >= 200 && status < 400) {
        // 检查页面是否有内容
        const bodyText = await page.evaluate(() => document.body.innerText);
        if (bodyText && bodyText.length > 100) {
          workingUrl = url;
          console.log(`   ✅ ${protocol.toUpperCase()} 可用 (${status})`);
          break;
        }
      }
    } catch (e) {
      console.log(`   ❌ ${protocol.toUpperCase()} 失败: ${e.message.substring(0, 30)}`);
    }
  }

  await page.close();
  return workingUrl;
}

async function main() {
  console.log('🔍 网站可用性检测 v2 (HTTP/HTTPS自动切换)\n');
  console.log(`检测网站数量: ${ALL_SITES.length}\n`);

  const browser = await chromium.launch({
    headless: CONFIG.headless,
    args: ['--ignore-certificate-errors', '--ignore-ssl-errors']
  });

  let checked = 0;

  for (const site of ALL_SITES) {
    checked++;
    process.stdout.write(`[${checked}/${ALL_SITES.length}] ${site.name} (${site.domain}) ... `);

    const workingUrl = await testSite(browser, site);

    if (workingUrl) {
      results.available.push({
        name: site.name,
        url: workingUrl,
        search: getSearchPath(workingUrl)
      });
    } else {
      results.unavailable.push({
        name: site.name,
        domain: site.domain
      });
    }
  }

  await browser.close();

  // 输出结果
  console.log('\n' + '='.repeat(60));
  console.log(`\n✅ 可用网站 (${results.available.length} 个):\n`);

  for (const site of results.available) {
    console.log(`   ${site.name}`);
    console.log(`      ${site.url}`);
    console.log(`      搜索: ${site.url}${site.search}关键词`);
  }

  console.log(`\n❌ 不可用网站 (${results.unavailable.length} 个):\n`);

  for (const site of results.unavailable) {
    console.log(`   ${site.name} (${site.domain})`);
  }

  // 保存可用网站列表
  const fs = require('fs');
  fs.writeFileSync('./available-sites.json', JSON.stringify(results.available, null, 2));
  console.log(`\n💾 可用网站列表已保存: available-sites.json`);
}

function getSearchPath(url) {
  if (url.includes('bidcenter')) return '/search/?kw=';
  if (url.includes('ccgp')) return '/search/?keyword=';
  if (url.includes('ggzy')) return '/search/?keyword=';
  if (url.includes('chinabidding')) return '/search/';
  if (url.includes('zbytb')) return '/search/';
  if (url.includes('b2b.10086')) return '/';
  if (url.includes('ecp.sgcc')) return '/search/';
  if (url.includes('bidding.csg')) return '/search/';
  return '/search/';
}

main().catch(console.error);
