#!/usr/bin/env node

/**
 * bidcenter.com.cn 备用访问方式测试
 *
 * 测试:
 * 1. 直接请求页面HTML源码看是否有API线索
 * 2. 访问移动版页面
 * 3. 访问简化版页面
 */

const https = require('https');
const http = require('http');

function fetchUrl(url, timeout = 15000) {
  return new Promise((resolve, reject) => {
    const lib = url.startsWith('https') ? https : http;
    const req = lib.get(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'zh-CN,zh;q=0.9,en;q=0.8',
        'Accept-Encoding': 'gzip, deflate, br',
        'Connection': 'keep-alive'
      }
    }, res => {
      // 处理重定向
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        console.log('   重定向到:', res.headers.location);
        resolve(fetchUrl(res.headers.location, timeout));
        return;
      }

      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        resolve({
          statusCode: res.statusCode,
          headers: res.headers,
          body: data,
          finalUrl: url
        });
      });
    });

    req.setTimeout(timeout, () => {
      req.destroy();
      reject(new Error(`Timeout after ${timeout}ms`));
    });

    req.on('error', reject);
  });
}

async function analyzeDirectFetch() {
  const TARGET_URL = 'https://www.bidcenter.com.cn/news-417623258-1.html';
  const MOBILE_URL = 'https://m.bidcenter.com.cn/news-417623258-1.html';
  const PRINT_URL = 'https://www.bidcenter.com.cn/print/news-417623258-1.html';

  console.log('='.repeat(60));
  console.log('bidcenter.com.cn 页面分析报告');
  console.log('='.repeat(60));

  // 1. 分析主页面源码
  console.log('\n1️⃣ 主页面源码分析');
  console.log('-'.repeat(40));
  try {
    const mainPage = await fetchUrl(TARGET_URL, 20000);
    console.log('状态码:', mainPage.statusCode);
    console.log('最终URL:', mainPage.finalUrl);

    // 检查页面内容中是否有JSON数据
    const body = mainPage.body;

    // 查找各种API URL模式
    const apiPatterns = [
      /https?:\/\/[^\s"'<>]+\.(?:json|ashx|api|php|aspx?)[^\s"'<>]*/gi,
      /window\.__[A-Z][a-zA-Z]+\s*=/gi,
      /var\s+\w+Data\s*=/gi,
      /fetch\(['"]([^'"]+)['"]\)/gi,
      /\$\.get\(['"]([^'"]+)['"]/gi,
      /axios\.[get|post]\(['"]([^'"]+)['"]/gi
    ];

    console.log('\n发现的API/数据URL模式:');
    apiPatterns.forEach(pattern => {
      const matches = body.match(pattern);
      if (matches) {
        console.log(`  [${pattern}]`);
        matches.forEach(m => console.log(`    ${m.substring(0, 100)}`));
      }
    });

    // 查找script标签中的JSON
    const scriptJsonMatches = body.match(/<script[^>]*>[\s\S]*?<\/script>/gi) || [];
    console.log('\n脚本标签数量:', scriptJsonMatches.length);

    // 检查是否有搜索结果的API模式
    const searchApiPatterns = [
      /Search/gi,
      /GetList/gi,
      /GetDetail/gi,
      /api/gi,
      /\.do/gi,
      /\.action/gi
    ];

    console.log('\n可能的API模式关键词:');
    searchApiPatterns.forEach(pattern => {
      if (pattern.test(body)) {
        console.log(`  包含: ${pattern}`);
      }
    });

    // 保存页面内容用于详细分析
    require('fs').writeFileSync('bidcenter-original-page.html', body);
    console.log('\n💾 页面源码已保存: bidcenter-original-page.html');

    // 分析meta标签
    const metaMatch = body.match(/<meta[^>]*>/gi) || [];
    console.log('\nMeta标签:');
    metaMatch.slice(0, 10).forEach(m => console.log(' ', m.substring(0, 80)));

  } catch (error) {
    console.error('主页面获取失败:', error.message);
  }

  // 2. 分析移动版页面
  console.log('\n\n2️⃣ 移动版页面分析');
  console.log('-'.repeat(40));
  try {
    const mobilePage = await fetchUrl(MOBILE_URL, 20000);
    console.log('状态码:', mobilePage.statusCode);
    console.log('最终URL:', mobilePage.finalUrl);

    // 查找关键内容
    const mobileBody = mobilePage.body;

    // 检查是否是真正的移动版
    const hasMobileTheme = /mobile|m\.bidcenter|wap|touch/i.test(mobileBody);
    console.log('包含移动版标识:', hasMobileTheme);

    // 查找正文内容
    const contentPatterns = [
      /<article[^>]*>[\s\S]*?<\/article>/i,
      /<div[^>]*class="[^"]*content[^"]*"[^>]*>[\s\S]{100,5000}/i,
      /<div[^>]*class="[^"]*detail[^"]*"[^>]*>[\s\S]{100,5000}/i
    ];

    console.log('\n内容块匹配:');
    contentPatterns.forEach(pattern => {
      const match = mobileBody.match(pattern);
      if (match) {
        console.log(`  找到: ${match[0].substring(0, 100)}...`);
      }
    });

    // 保存移动版页面
    require('fs').writeFileSync('bidcenter-mobile-page.html', mobileBody);
    console.log('\n💾 移动版页面已保存: bidcenter-mobile-page.html');

  } catch (error) {
    console.error('移动版获取失败:', error.message);
  }

  // 3. 分析打印版页面
  console.log('\n\n3️⃣ 打印版/简化版页面分析');
  console.log('-'.repeat(40));
  try {
    const printPage = await fetchUrl(PRINT_URL, 20000);
    console.log('状态码:', printPage.statusCode);
    console.log('最终URL:', printPage.finalUrl);

    // 检查页面内容
    const printBody = printPage.body;

    // 检查是否是简化版本
    const hasPrintStyles = /print|simplified/i.test(printBody);
    console.log('包含打印/简化标识:', hasPrintStyles);

    // 查找正文
    const articleMatch = printBody.match(/<article[^>]*>([\s\S]{100,10000})<\/article>/i);
    if (articleMatch) {
      console.log('\n找到<article>内容, 长度:', articleMatch[1].length);

      // 清理HTML标签
      const textContent = articleMatch[1].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
      console.log('文本预览:', textContent.substring(0, 200));
    }

    // 保存打印版页面
    require('fs').writeFileSync('bidcenter-print-page.html', printBody);
    console.log('\n💾 打印版页面已保存: bidcenter-print-page.html');

  } catch (error) {
    console.error('打印版获取失败:', error.message);
  }

  // 4. URL结构总结
  console.log('\n\n4️⃣ URL结构总结');
  console.log('-'.repeat(40));
  console.log('详情页URL格式: news-{id}-{page}.html');
  console.log('示例: https://www.bidcenter.com.cn/news-417623258-1.html');
  console.log('');
  console.log('可能的URL变体:');
  console.log('  - https://www.bidcenter.com.cn/news-{id}.html (无分页)');
  console.log('  - https://www.bidcenter.com.cn/news-{id}-2.html (第二页)');
  console.log('  - https://m.bidcenter.com.cn/news-{id}-{page}.html (移动版)');
  console.log('  - https://www.bidcenter.com.cn/print/news-{id}-{page}.html (打印版)');

  // 5. 检查是否有搜索/列表API
  console.log('\n\n5️⃣ 列表页URL模式测试');
  console.log('-'.repeat(40));

  const listPageUrl = 'https://www.bidcenter.com.cn/search.aspx?keywords=%E5%85%AC%E5%8D%8F%E5%8F%8A%E5%95%86%E5%8A%A0&classify=';
  console.log('搜索列表页示例:', listPageUrl);

  try {
    const listPage = await fetchUrl(listPageUrl, 20000);
    console.log('状态码:', listPage.statusCode);

    // 查找列表项中的URL模式
    const listItemMatches = listPage.body.match(/href="([^"]*news-\d+[^"]*)"/gi) || [];
    console.log('\n列表中找到的详情页链接数量:', listItemMatches.length);
    if (listItemMatches.length > 0) {
      console.log('示例链接:');
      listItemMatches.slice(0, 5).forEach(m => console.log(' ', m));
    }

  } catch (error) {
    console.error('列表页获取失败:', error.message);
  }

  console.log('\n' + '='.repeat(60));
  console.log('✅ 分析完成');
  console.log('='.repeat(60));
}

analyzeDirectFetch().catch(console.error);