نظام قاعدة البيانات - SQLite مع Telegram Integration
// ====================================================

const http = require('http');
const url = require('url');
const sqlite3 = require('sqlite3').verbose();
const path = require('path');

// =====================================================
// إعدادات Telegram
// =====================================================
const TELEGRAM_TOKEN = '8918174174:AAHvXkZBT5tL8mmivgLMYVaNzwVf3y8_6Xc';
const TELEGRAM_CHAT_ID = '8652393029';

// =====================================================
// إعدادات قاعدة البيانات
// =====================================================
const DB_PATH = path.join(__dirname, 'orders.db');
let db;

// إنشاء أو فتح قاعدة البيانات
function initDatabase() {
    return new Promise((resolve, reject) => {
        db = new sqlite3.Database(DB_PATH, (err) => {
            if (err) {
                console.error('❌ خطأ في الاتصال بقاعدة البيانات:', err.message);
                reject(err);
            } else {
                console.log('✅ قاعدة البيانات متصلة');
                createTable();
                resolve();
            }
        });
    });
}

// إنشاء جدول الطلبات إذا لم يكن موجود
function createTable() {
    const sql = `
        CREATE TABLE IF NOT EXISTS orders (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL,
            phone TEXT NOT NULL,
            address TEXT NOT NULL,
            product TEXT NOT NULL,
            payment_method TEXT,
            card_last_four TEXT,
            price TEXT,
            telegram_message_id TEXT,
            status TEXT DEFAULT 'جديد',
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            notes TEXT
        )
    `;
    
    db.run(sql, (err) => {
        if (err) {
            console.error('❌ خطأ في إنشاء الجدول:', err.message);
        } else {
            console.log('✅ جدول الطلبات جاهز');
        }
    });
}

// =====================================================
// إرسال البيانات إلى Telegram
// =====================================================
function sendToTelegram(orderData) {
    return new Promise((resolve, reject) => {
        const message = formatTelegramMessage(orderData);
        
        const postData = JSON.stringify({
            chat_id: TELEGRAM_CHAT_ID,
            text: message,
            parse_mode: 'HTML'
        });

        const options = {
            hostname: 'api.telegram.org',
            path: `/bot${TELEGRAM_TOKEN}/sendMessage`,
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Content-Length': Buffer.byteLength(postData)
            }
        };

        const req = http.request(options, (res) => {
            let data = '';
            res.on('data', (chunk) => { data += chunk; });
            res.on('end', () => {
                try {
                    const response = JSON.parse(data);
                    if (response.ok) {
                        console.log('✅ تم الإرسال إلى Telegram - Message ID:', response.result.message_id);
                        resolve(response.result.message_id);
                    } else {
                        console.error('❌ فشل الإرسال إلى Telegram:', response.description);
                        reject(response.description);
                    }
                } catch (e) {
                    reject(e);
                }
            });
        });

        req.on('error', reject);
        req.write(postData);
        req.end();
    });
}

// تنسيق الرسالة للتلغرام
function formatTelegramMessage(orderData) {
    return `
🛒 <b>طلب جديد!</b>

👤 <b>الاسم:</b> ${orderData.name}
📱 <b>الهاتف:</b> ${orderData.phone}
📍 <b>العنوان:</b> ${orderData.address}

🛒 <b>المنتجات:</b>
${orderData.product}

💳 <b>طريقة الدفع:</b> ${orderData.payment_method || 'لم يحدد'}
🔒 <b>البطاقة (آخر 4 أرقام):</b> ${orderData.card_last_four || 'N/A'}
💰 <b>السعر:</b> ${orderData.price || 'لم يحدد'}

🕐 <b>الوقت:</b> ${new Date().toLocaleString('ar-KW')}
    `;
}

// =====================================================
// حفظ الطلب في قاعدة البيانات
// =====================================================
function saveOrderToDatabase(orderData, telegramMessageId) {
    return new Promise((resolve, reject) => {
        const sql = `
            INSERT INTO orders (name, phone, address, product, payment_method, card_last_four, price, telegram_message_id, status)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'جديد')
        `;
        
        const params = [
            orderData.name,
            orderData.phone,
            orderData.address,
            orderData.product,
            orderData.payment_method || '',
            orderData.card_last_four || '',
            orderData.price || '',
            telegramMessageId || ''
        ];

        db.run(sql, params, function(err) {
            if (err) {
                console.error('❌ خطأ في حفظ الطلب:', err.message);
                reject(err);
            } else {
                console.log('✅ تم حفظ الطلب في قاعدة البيانات - ID:', this.lastID);
                resolve({ id: this.lastID, ...orderData, telegram_message_id: telegramMessageId });
            }
        });
    });
}

// =====================================================
// الخادم
// =====================================================
const server = http.createServer(async (req, res) => {
    const parsedUrl = url.parse(req.url, true);
    const pathname = parsedUrl.pathname;

    // تعيين CORS headers
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    res.setHeader('Content-Type', 'application/json');

    if (req.method === 'OPTIONS') {
        res.writeHead(200);
        res.end();
        return;
    }

    // ==================== المسارات ====================

    // 1. حالة الخادم
    if (pathname === '/api/status') {
        res.writeHead(200);
        res.end(JSON.stringify({ 
            success: true, 
            message: '✅ الخادم يعمل بنجاح',
            database: 'SQLite Connected',
            telegram: 'Connected'
        }));
    }

    // 2. استقبال الطلب الجديد
    else if (pathname === '/api/send-order' && req.method === 'POST') {
        let body = '';
        
        req.on('data', chunk => {
            body += chunk.toString();
        });

        req.on('end', async () => {
            try {
                const orderData = JSON.parse(body);
                console.log('\n📨 تم استقبال طلب جديد:', orderData.name);

                // 1. إرسال إلى Telegram
                const telegramMessageId = await sendToTelegram(orderData);
                
                // 2. حفظ في قاعدة البيانات
                const savedOrder = await saveOrderToDatabase(orderData, telegramMessageId);

                res.writeHead(200);
                res.end(JSON.stringify({
                    success: true,
                    message: '✅ تم حفظ الطلب بنجاح!',
                    orderId: savedOrder.id,
                    telegramMessageId: telegramMessageId
                }));

            } catch (error) {
                console.error('❌ خطأ:', error);
                res.writeHead(500);
                res.end(JSON.stringify({
                    success: false,
                    message: '❌ حدث خطأ: ' + error.message
                }));
            }
        });
    }

    // 3. الحصول على جميع الطلبات
    else if (pathname === '/api/orders' && req.method === 'GET') {
        db.all('SELECT * FROM orders ORDER BY created_at DESC', (err, rows) => {
            if (err) {
                res.writeHead(500);
                res.end(JSON.stringify({ success: false, message: err.message }));
            } else {
                res.writeHead(200);
                res.end(JSON.stringify({
                    success: true,
                    count: rows.length,
                    orders: rows
                }));
            }
        });
    }

    // 4. الحصول على طلب واحد
    else if (pathname.startsWith('/api/orders/') && req.method === 'GET') {
        const orderId = pathname.split('/').pop();
        db.get('SELECT * FROM orders WHERE id = ?', [orderId], (err, row) => {
            if (err) {
                res.writeHead(500);
                res.end(JSON.stringify({ success: false, message: err.message }));
            } else if (!row) {
                res.writeHead(404);
                res.end(JSON.stringify({ success: false, message: 'الطلب غير موجود' }));
            } else {
                res.writeHead(200);
                res.end(JSON.stringify({ success: true, order: row }));
            }
        });
    }

    // 5. تحديث حالة الطلب
    else if (pathname.startsWith('/api/orders/') && req.method === 'PUT') {
        let body = '';
        req.on('data', chunk => { body += chunk; });
        req.on('end', () => {
            try {
                const { status, notes } = JSON.parse(body);
                const orderId = pathname.split('/').pop();
                
                db.run(
                    'UPDATE orders SET status = ?, notes = ? WHERE id = ?',
                    [status, notes, orderId],
                    function(err) {
                        if (err) {
                            res.writeHead(500);
                            res.end(JSON.stringify({ success: false, message: err.message }));
                        } else {
                            res.writeHead(200);
                            res.end(JSON.stringify({
                                success: true,
                                message: '✅ تم تحديث الطلب'
                            }));
                        }
                    }
                );
            } catch (e) {
                res.writeHead(400);
                res.end(JSON.stringify({ success: false, message: e.message }));
            }
        });
    }

    // 6. حذف طلب
    else if (pathname.startsWith('/api/orders/') && req.method === 'DELETE') {
        const orderId = pathname.split('/').pop();
        db.run('DELETE FROM orders WHERE id = ?', [orderId], function(err) {
            if (err) {
                res.writeHead(500);
                res.end(JSON.stringify({ success: false, message: err.message }));
            } else {
                res.writeHead(200);
                res.end(JSON.stringify({
                    success: true,
                    message: '✅ تم حذف الطلب'
                }));
            }
        });
    }

    // 7. البحث عن طلبات
    else if (pathname === '/api/search' && req.method === 'GET') {
        const query = parsedUrl.query.q || '';
        db.all(
            'SELECT * FROM orders WHERE name LIKE ? OR phone LIKE ? OR address LIKE ? ORDER BY created_at DESC',
            [`%${query}%`, `%${query}%`, `%${query}%`],
            (err, rows) => {
                if (err) {
                    res.writeHead(500);
                    res.end(JSON.stringify({ success: false, message: err.message }));
                } else {
                    res.writeHead(200);
                    res.end(JSON.stringify({
                        success: true,
                        count: rows.length,
                        results: rows
                    }));
                }
            }
        );
    }

    // 8. الإحصائيات
    else if (pathname === '/api/stats' && req.method === 'GET') {
        db.get(
            `SELECT 
                COUNT(*) as total_orders,
                SUM(CASE WHEN status = 'جديد' THEN 1 ELSE 0 END) as new_orders,
                SUM(CASE WHEN status = 'قيد المعالجة' THEN 1 ELSE 0 END) as processing,
                SUM(CASE WHEN status = 'مكتمل' THEN 1 ELSE 0 END) as completed
            FROM orders`,
            (err, row) => {
                if (err) {
                    res.writeHead(500);
                    res.end(JSON.stringify({ success: false, message: err.message }));
                } else {
                    res.writeHead(200);
                    res.end(JSON.stringify({ success: true, stats: row }));
                }
            }
        );
    }

    // الصفحة الافتراضية
    else {
        res.writeHead(404);
        res.end(JSON.stringify({ 
            success: false, 
            message: '❌ المسار غير موجود',
            available_routes: [
                'GET /api/status - حالة الخادم',
                'POST /api/send-order - إرسال طلب جديد',
                'GET /api/orders - جميع الطلبات',
                'GET /api/orders/:id - طلب واحد',
                'PUT /api/orders/:id - تحديث الطلب',
                'DELETE /api/orders/:id - حذف الطلب',
                'GET /api/search?q=query - البحث',
                'GET /api/stats - الإحصائيات'
            ]
        }));
    }
});

// =====================================================
// تشغيل الخادم
// =====================================================
const PORT = 3000;

async function start() {
    try {
        await initDatabase();
        
        server.listen(PORT, () => {
            console.log('');
            console.log('╔════════════════════════════════════════════════════════════╗');
            console.log('║                                                            ║');
            console.log('║        🚀 الخادم يعمل مع قاعدة بيانات SQLite! 🚀           ║');
            console.log('║                                                            ║');
            console.log('╚════════════════════════════════════════════════════════════╝');
            console.log('');
            console.log('📍 الخادم: http://localhost:' + PORT);
            console.log('📤 إرسال طلب: http://localhost:' + PORT + '/api/send-order');
            console.log('📊 عرض الطلبات: http://localhost:' + PORT + '/api/orders');
            console.log('📈 الإحصائيات: http://localhost:' + PORT + '/api/stats');
            console.log('');
            console.log('✅ قاعدة البيانات: orders.db');
            console.log('✅ Telegram: معدّ وجاهز');
            console.log('');
        });
    } catch (error) {
        console.error('❌ خطأ في بدء الخادم:', error);
        process.exit(1);
    }
}

start();

// معالجة الأخطاء
process.on('SIGINT', () => {
    console.log('\n❌ إيقاف الخادم...');
    if (db) db.close();
    process.exit(0);
});
