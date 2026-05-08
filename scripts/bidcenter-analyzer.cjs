#!/usr/bin/env node

/**
 * bidcenter.com.cn 页面加载分析脚本
 *
 * 分析详情页的加载机制:
 * - 是否有API调用返回JSON数据
 * - URL模式分析
 * - 嵌入式JSON数据
 * - 移动版/简化版检测
 */

const { chromium } = require('playwright');

const TARGET_URL = 'https://www.bidcenter.com.cn/news-417623258-1.html';
const OUTPUT_FILE = 'bidcenter-analysis.json';

async function analyzePage() {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();

  const analysis = {
    url: TARGET_URL,
    timestamp: new Date().toISOString(),
    networkCalls: [],
    embeddedJson: [],
    urlPatterns: {
      detailPage: TARGET_URL,
      regex: ''
    },
    mobileVersion: null,
    simplifiedVersion: null,
    pageTitle: '',
    finalUrl: '',
    anyStructuredData: false
  };

  // 监听网络请求
  page.on('request', request => {
    const url = request.url();
    const resourceType = request.resourceType();

    // 只关注XHR和fetch请求
    if (resourceType === 'xhr' || resourceType === 'fetch') {
      analysis.networkCalls.push({
        url: url,
        method: request.method(),
        resourceType: resourceType
      });
    }
  });

  // 监听网络响应
  page.on('response', async response => {
    const url = response.url();
    const resourceType = response.request().resourceType();
    const contentType = response.headers()['content-type'] || '';

    // 检查JSON响应
    if ((resourceType === 'xhr' || resourceType === 'fetch') &&
        (contentType.includes('json') || url.includes('.json'))) {
      try {
        const body = await response.text();
        let jsonData = null;
        try {
          jsonData = JSON.parse(body);
        } catch (e) {
          // 不是有效JSON
        }

        // 检查是否包含success或data字段
        if (jsonData && (jsonData.success !== undefined || jsonData.data !== undefined)) {
          analysis.networkCalls.push({
            url: url,
            method: response.request().method(),
            contentType: contentType,
            isJson: true,
            hasSuccess: jsonData.success !== undefined,
            hasData: jsonData.data !== undefined,
            keys: jsonData ? Object.keys(jsonData) : []
          });
          analysis.anyStructuredData = true;
        }
      } catch (e) {
        // 忽略解析错误
      }
    }
  });

  // 监听console消息
  page.on('console', msg => {
    if (msg.type() === 'error') {
      console.log('[Console Error]', msg.text());
    }
  });

  try {
    console.log('🌐 开始分析 bidcenter.com.cn 页面加载机制...\n');

    // 1. 打开页面
    console.log('📄 访问页面:', TARGET_URL);
    const response = await page.goto(TARGET_URL, {
      waitUntil: 'networkidle',
      timeout: 30000
    });

    analysis.statusCode = response.status();
    analysis.finalUrl = page.url();

    // 等待额外5秒
    await page.waitForTimeout(5000);

    console.log('   状态码:', response.status());
    console.log('   最终URL:', page.url());

    // 2. 获取页面标题
    analysis.pageTitle = await page.title();
    console.log('   页面标题:', analysis.pageTitle);

    // 3. 分析URL模式
    console.log('\n🔗 URL模式分析:');
    const urlPath = new URL(TARGET_URL).pathname;
    // news-417623258-1.html 格式分析
    const detailMatch = urlPath.match(/news-(\d+)-(\d+)\.html/);
    if (detailMatch) {
      analysis.urlPatterns.regex = 'news-{id}-{page}.html';
      analysis.urlPatterns.idGroup = detailMatch[1];
      analysis.urlPatterns.pageGroup = detailMatch[2];
      console.log('   匹配模式: news-{id}-{page}.html');
      console.log('   ID:', detailMatch[1], '页码:', detailMatch[2]);
    }

    // 测试其他URL格式变体
    analysis.urlPatterns.alternatives = [
      'news-{id}-1.html (当前详情页)',
      'news-{id}.html (可能无分页)',
      'content-{id}.html (可能的内容页)',
      'detail-{id}.html (可能的详情页)'
    ];
    console.log('   可能的URL变体:', analysis.urlPatterns.alternatives.join(', '));

    // 4. 检查移动版
    console.log('\n📱 检查移动版:');
    const mobileUrls = [
      TARGET_URL.replace('www.bidcenter.com.cn', 'm.bidcenter.com.cn'),
      TARGET_URL.replace('www.bidcenter.com.cn', 'wap.bidcenter.com.cn'),
      TARGET_URL.replace('www.bidcenter.com.cn', 'touch.bidcenter.com.cn')
    ];

    for (const mobileUrl of mobileUrls) {
      try {
        const mobileResponse = await page.goto(mobileUrl, {
          waitUntil: 'domcontentloaded',
          timeout: 10000
        });
        if (mobileResponse && mobileResponse.status() === 200) {
          analysis.mobileVersion = {
            url: mobileUrl,
            status: mobileResponse.status()
          };
          console.log('   找到移动版:', mobileUrl);
        }
      } catch (e) {
        console.log('   不存在:', mobileUrl.split('//')[1]);
      }
    }
    if (!analysis.mobileVersion) {
      console.log('   未找到独立移动版');
    }

    // 5. 检查简化版/打印版
    console.log('\n🖨️ 检查简化/打印版:');
    const simplifiedUrls = [
      TARGET_URL.replace('.html', '-print.html'),
      TARGET_URL.replace('.html', '.print.html'),
      TARGET_URL.replace('.html', '-simple.html'),
      TARGET_URL.replace('news-', 'print/news-')
    ];

    for (const simpUrl of simplifiedUrls) {
      try {
        const simpResponse = await page.goto(simpUrl, {
          waitUntil: 'domcontentloaded',
          timeout: 10000
        });
        if (simpResponse && simpResponse.status() === 200) {
          analysis.simplifiedVersion = {
            url: simpUrl,
            status: simpResponse.status()
          };
          console.log('   找到简化版:', simpUrl);
        }
      } catch (e) {
        // 忽略
      }
    }
    if (!analysis.simplifiedVersion) {
      console.log('   未找到简化版');
    }

    // 6. 查找嵌入式JSON数据
    console.log('\n📦 查找嵌入式JSON数据:');
    const jsonPatterns = await page.evaluate(() => {
      const results = [];

      // 查找script标签中的JSON
      const scripts = document.querySelectorAll('script');
      scripts.forEach((script, idx) => {
        const content = script.textContent;

        // 尝试匹配各种JSON模式
        const patterns = [
          /\{[^{}]*"(?:success|data|code|status)"[^{}]*\}/g,
          /window\.__[A-Z][a-zA-Z]+\s*=\s*(\{[^;]+\});?/g,
          /var\s+\w+\s*=\s*(\{[^;]+\});?/g
        ];

        patterns.forEach(pattern => {
          let match;
          while ((match = pattern.exec(content)) !== null) {
            try {
              const parsed = JSON.parse(match[0]);
              results.push({
                type: 'script',
                index: idx,
                keys: Object.keys(parsed),
                sample: JSON.stringify(parsed).substring(0, 200)
              });
            } catch (e) {
              // 不是有效JSON，继续尝试
            }
          }
        });
      });

      // 查找data-*属性
      const dataElements = document.querySelectorAll('[data-json], [data-config], [data-info]');
      dataElements.forEach(el => {
        const json = el.getAttribute('data-json') || el.getAttribute('data-config') || el.getAttribute('data-info');
        if (json) {
          try {
            const parsed = JSON.parse(json);
            results.push({
              type: 'data-attribute',
              attr: json.startsWith('{') ? 'data-json' : 'other',
              keys: Object.keys(parsed)
            });
          } catch (e) {
            // 不是有效JSON
          }
        }
      });

      // 查找meta标签中的JSON-LD
      const metaTags = document.querySelectorAll('script[type="application/ld+json"]');
      metaTags.forEach((script, idx) => {
        try {
          const parsed = JSON.parse(script.textContent);
          results.push({
            type: 'ld+json',
            index: idx,
            structure: Array.isArray(parsed) ? 'array' : typeof parsed,
            keys: Array.isArray(parsed) ? ['Array of ' + parsed.length] : Object.keys(parsed)
          });
        } catch (e) {
          // 解析失败
        }
      });

      return results;
    });

    if (jsonPatterns.length > 0) {
      analysis.embeddedJson = jsonPatterns;
      console.log('   找到', jsonPatterns.length, '处嵌入式数据');
      jsonPatterns.forEach((item, i) => {
        console.log(`   [${i+1}] ${item.type}: keys=${JSON.stringify(item.keys)}`);
      });
    } else {
      console.log('   未找到嵌入式JSON');
    }

    // 7. 打印网络请求摘要
    console.log('\n📡 网络请求摘要:');
    const xhrCalls = analysis.networkCalls.filter(c => c.hasData !== undefined);
    if (xhrCalls.length > 0) {
      console.log('   找到', xhrCalls.length, '个可能包含数据的API调用:');
      xhrCalls.forEach((call, i) => {
        console.log(`   [${i+1}] ${call.url}`);
        console.log(`       keys: ${call.keys.join(', ')}`);
      });
    } else {
      console.log('   未发现返回JSON的API调用');
    }

    // 8. 分析页面结构
    console.log('\n📋 页面结构分析:');
    const pageStructure = await page.evaluate(() => {
      return {
        hasArticle: !!document.querySelector('article'),
        hasMain: !!document.querySelector('main'),
        articleTitle: document.querySelector('h1')?.textContent?.trim() || '',
        contentSelectors: ['.article-content', '.detail-content', '.content', '#content']
          .filter(s => !!document.querySelector(s))
          .map(s => ({ selector: s, exists: true })),
        hasPagination: !!document.querySelector('.pagination, .page, [class*="page"]'),
        hasSidebar: !!document.querySelector('aside, .sidebar, [class*="side"]')
      };
    });

    console.log('   文章标题元素:', pageStructure.articleTitle.substring(0, 60));
    console.log('   存在内容选择器:', pageStructure.contentSelectors.map(c => c.selector).join(', ') || '无');
    console.log('   存在分页:', pageStructure.hasPagination);
    console.log('   存在侧边栏:', pageStructure.hasSidebar);

    // 9. 尝试提取完整正文
    console.log('\n📝 正文提取测试:');
    const content = await page.evaluate(() => {
      const selectors = [
        '.article-content', '.detail-content', '.content', '#content',
        'article', 'main', '.main_content'
      ];
      for (const sel of selectors) {
        const el = document.querySelector(sel);
        if (el && el.textContent.trim().length > 100) {
          return {
            selector: sel,
            length: el.textContent.trim().length,
            preview: el.textContent.trim().substring(0, 200)
          };
        }
      }
      return null;
    });

    if (content) {
      console.log('   选择器:', content.selector);
      console.log('   长度:', content.length, '字符');
      console.log('   预览:', content.preview + '...');
    } else {
      console.log('   无法提取正文');
    }

    // 保存结果
    const fs = require('fs');
    fs.writeFileSync(OUTPUT_FILE, JSON.stringify(analysis, null, 2));
    console.log('\n💾 分析结果已保存到:', OUTPUT_FILE);

    // 总结
    console.log('\n' + '='.repeat(60));
    console.log('📊 分析总结:');
    console.log('='.repeat(60));
    console.log('1. API调用返回结构化数据:', analysis.anyStructuredData ? '是' : '否');
    console.log('2. URL模式:', analysis.urlPatterns.regex || 'news-{id}-{page}.html');
    console.log('3. 嵌入式JSON:', analysis.embeddedJson.length > 0 ? '有' : '无');
    console.log('4. 移动版:', analysis.mobileVersion ? analysis.mobileVersion.url : '未检测到');
    console.log('5. 简化版:', analysis.simplifiedVersion ? analysis.simplifiedVersion.url : '未检测到');

  } catch (error) {
    console.error('❌ 分析失败:', error.message);
    analysis.error = error.message;
  } finally {
    await browser.close();
  }

  return analysis;
}

// 运行分析
analyzePage().then(result => {
  console.log('\n✅ 分析完成');
  process.exit(0);
}).catch(err => {
  console.error('💥 致命错误:', err);
  process.exit(1);
});