// خادم Node.js للتعامل مع طلبات Telegram
// يستقبل البيانات من الموقع ويرسلها إلى Telegram بأمان

const http = require('http');
const querystring = require('querystring');

// إعدادات Telegram
const TELEGRAM_BOT_TOKEN = '8918174174:AAHvXkZBT5tL8mmivgLMYVaNzwVf3y8_6Xc';
const TELEGRAM_CHAT_ID = '8652393029';
const TELEGRAM_API_URL = `https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/sendMessage`;

// المنفذ (Port) الذي سيستمع عليه الخادم
const PORT = 3000;

// إنشاء خادم HTTP
const server = http.createServer(async (req, res) => {
  // معالجة CORS - السماح بالطلبات من أي مصدر
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  res.setHeader('Content-Type', 'application/json; charset=utf-8');

  // معالجة طلبات OPTIONS (Preflight requests)
  if (req.method === 'OPTIONS') {
    res.writeHead(200);
    res.end();
    return;
  }

  // معالجة طلب POST لإرسال الطلب إلى Telegram
  if (req.method === 'POST' && req.url === '/api/send-order') {
    let body = '';

    req.on('data', chunk => {
      body += chunk.toString();
    });

    req.on('end', async () => {
      try {
        const data = JSON.parse(body);
        
        // التحقق من وجود البيانات المطلوبة
        if (!data.name || !data.phone || !data.address || !data.product) {
          res.writeHead(400);
          res.end(JSON.stringify({
            success: false,
            message: 'بيانات غير كاملة'
          }));
          return;
        }

        // تنسيق الرسالة للإرسال إلى Telegram
        const message = `
📦 <b>طلب جديد من الموقع</b>

👤 <b>الاسم:</b> ${data.name}
📱 <b>الهاتف:</b> ${data.phone}
📍 <b>العنوان:</b> ${data.address}
🍗 <b>الطلب:</b> ${data.product}
⏰ <b>الوقت:</b> ${new Date().toLocaleString('ar-KW')}
        `.trim();

        // إرسال الرسالة إلى Telegram
        const telegramResponse = await fetch(TELEGRAM_API_URL, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            chat_id: TELEGRAM_CHAT_ID,
            text: message,
            parse_mode: 'HTML'
          })
        });

        const telegramData = await telegramResponse.json();

        if (telegramData.ok) {
          res.writeHead(200);
          res.end(JSON.stringify({
            success: true,
            message: '✅ تم إرسال الطلب بنجاح!'
          }));
          console.log('✅ طلب مرسول بنجاح:', data.name);
        } else {
          res.writeHead(500);
          res.end(JSON.stringify({
            success: false,
            message: 'خطأ في إرسال الطلب'
          }));
          console.log('❌ خطأ من Telegram:', telegramData);
        }

      } catch (error) {
        console.error('❌ خطأ:', error);
        res.writeHead(500);
        res.end(JSON.stringify({
          success: false,
          message: 'خطأ في معالجة الطلب'
        }));
      }
    });

  } else if (req.url === '/api/status') {
    // اختبار الخادم
    res.writeHead(200);
    res.end(JSON.stringify({
      status: '✅ الخادم يعمل بشكل صحيح',
      timestamp: new Date().toLocaleString('ar-KW')
    }));

  } else {
    res.writeHead(404);
    res.end(JSON.stringify({
      error: 'الطلب غير موجود'
    }));
  }
});

// بدء الخادم
server.listen(PORT, () => {
  console.log(`🚀 الخادم يعمل على http://localhost:${PORT}`);
  console.log(`📤 نقطة نهاية الإرسال: http://localhost:${PORT}/api/send-order`);
  console.log(`✅ اختبر الاتصال: http://localhost:${PORT}/api/status`);
});
