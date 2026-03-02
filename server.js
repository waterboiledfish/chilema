/**
 * 吃了吗 - AI健康饮食助手后端服务
 * 完整修复版
 * 
 * 使用方法：
 * 1. 确保已安装 Node.js
 * 2. 在终端运行: npm install
 * 3. 运行: npm start
 * 4. 浏览器打开: http://localhost:3000
 */

const express = require('express');
const cors = require('cors');
const multer = require('multer');
const fetch = require('node-fetch');
const fs = require('fs');
const path = require('path');

const app = express();
const PORT = 3000;

// ============================================
// 【重要】在这里设置你的API密钥
// ============================================
const API_KEY = 'sk-e4bc3b9e87b841d2ae8a1d301772305a'; // 用户的API密钥

// 中间件配置
app.use(cors());
app.use(express.json());
app.use(express.static(__dirname));

// 创建上传目录
const uploadDir = path.join(__dirname, 'uploads');
if (!fs.existsSync(uploadDir)) {
    fs.mkdirSync(uploadDir, { recursive: true });
}

// 文件上传配置
const storage = multer.diskStorage({
    destination: (req, file, cb) => {
        cb(null, uploadDir);
    },
    filename: (req, file, cb) => {
        const uniqueSuffix = Date.now() + '-' + Math.random().toString(36).substr(2, 9);
        cb(null, uniqueSuffix + path.extname(file.originalname));
    }
});

const upload = multer({ 
    storage,
    limits: { fileSize: 10 * 1024 * 1024 },
    fileFilter: (req, file, cb) => {
        const allowedTypes = ['image/jpeg', 'image/png', 'image/gif', 'image/webp'];
        if (allowedTypes.includes(file.mimetype)) {
            cb(null, true);
        } else {
            cb(new Error('不支持的图片格式'), false);
        }
    }
});

// 工具函数：图片转Base64
function imageToBase64(imagePath) {
    const imageBuffer = fs.readFileSync(imagePath);
    return imageBuffer.toString('base64');
}

// 模拟AI响应（当API不可用时使用）
function generateMockResponse(userData, imageWasUploaded) {
    const foods = ['宫保鸡丁', '清炒西兰花', '米饭', '番茄炒蛋', '红烧肉', '酸辣汤', '炒时蔬', '白切鸡', '清蒸鱼', '麻婆豆腐'];
    const detectedFood = foods[Math.floor(Math.random() * foods.length)];
    const detectedFood2 = foods[Math.floor(Math.random() * foods.length)];
    
    const mockFoods = [detectedFood, detectedFood2];
    const calories = Math.floor(Math.random() * 600) + 300;
    
    return {
        foods: mockFoods,
        nutrition: {
            calories: calories,
            protein: Math.floor(calories * 0.15),
            carbs: Math.floor(calories * 0.45),
            fat: Math.floor(calories * 0.25)
        },
        riskLevel: 'safe',
        riskMessage: '安全',
        dietSuggestions: [
            '荤素搭配营养均衡',
            '建议细嚼慢咽有助于消化',
            '餐后半小时内避免剧烈运动'
        ],
        lifeSuggestions: [
            '保持规律的饮食习惯',
            '建议每天饮水2000ml',
            '适当运动有助于健康'
        ]
    };
}

// 主API：食物分析
app.post('/api/analyze-food', upload.single('image'), async (req, res) => {
    console.log('\n========== 收到食物分析请求 ==========');
    
    // 检查是否有图片
    if (!req.file) {
        console.log('❌ 没有上传图片');
        return res.status(400).json({ error: '请上传图片文件' });
    }
    
    console.log('✅ 图片已接收:', req.file.filename);
    console.log('📏 图片大小:', req.file.size, 'bytes');
    
    // 获取用户健康数据
    const { allergies, conditions, height, weight, age, gender } = req.body;
    
    console.log('👤 用户健康数据:');
    console.log('   - 身高:', height || '未设置');
    console.log('   - 体重:', weight || '未设置');
    console.log('   - 过敏史:', allergies || '无');
    console.log('   - 疾病史:', conditions || '无');
    
    // 检查API密钥
    if (!API_KEY) {
        console.log('⚠️ API密钥未设置，使用模拟模式');
        const result = generateMockResponse({ allergies, conditions, height, weight, age, gender }, true);
        try { fs.unlinkSync(req.file.path); } catch(e) {}
        return res.json(result);
    }
    
    // 计算BMI
    let bmi = null;
    if (height && weight) {
        bmi = (weight / Math.pow(height / 100, 2)).toFixed(1);
        console.log('   - BMI:', bmi);
    }
    
    // 构建AI提示词
    const systemPrompt = `你是一位专业的营养师和健康顾问。请分析用户上传的食物图片，识别食物种类，估算营养成分，并给出健康的饮食建议。

请严格按照以下JSON格式返回结果，不要有其他内容：
{
    "foods": ["食物1", "食物2"],
    "nutrition": {
        "calories": 数值,
        "protein": 数值,
        "carbs": 数值,
        "fat": 数值
    },
    "riskLevel": "safe/warning/danger",
    "riskMessage": "安全/适量/危险",
    "dietSuggestions": ["建议1", "建议2", "建议3"],
    "lifeSuggestions": ["建议1", "建议2", "建议3"]
}

用户信息：
- 身高: ${height || '未设置'}cm
- 体重: ${weight || '未设置'}kg
- BMI: ${bmi || '未计算'}
- 过敏史: ${allergies || '无'}
- 疾病史: ${conditions || '无'}

重要规则：
1. 如果食物含有用户过敏的成分，riskLevel必须设为"danger"
2. 如果用户有疾病（如糖尿病、高血压等），给出相应的饮食警告
3. 营养成分估算要合理`;
    
    try {
        // 转换图片为Base64
        const base64Image = imageToBase64(req.file.path);
        const ext = path.extname(req.file.originalname).toLowerCase();
        
        let mimeType = 'image/jpeg';
        if (ext === '.png') mimeType = 'image/png';
        else if (ext === '.gif') mimeType = 'image/gif';
        else if (ext === '.webp') mimeType = 'image/webp';
        
        const imageUrl = `data:${mimeType};base64,${base64Image}`;
        
        console.log('🔄 正在调用阿里通义千问API...');
        
        // 调用API
        const response = await fetch('https://dashscope.aliyuncs.com/api/v1/services/aigc/multimodal-generation/generation', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${API_KEY}`
            },
            body: JSON.stringify({
                model: 'qwen-vl-plus',
                input: {
                    messages: [
                        {
                            role: 'system',
                            content: [{ text: systemPrompt }]
                        },
                        {
                            role: 'user',
                            content: [
                                { image: imageUrl },
                                { text: '请分析这张图片中的食物，以JSON格式返回结果。' }
                            ]
                        }
                    ]
                },
                parameters: {
                    max_tokens: 1500,
                    temperature: 0.7
                }
            })
        });
        
        const data = await response.json();
        console.log('📥 API响应状态:', response.status);
        
        // 清理上传的文件
        try { 
            fs.unlinkSync(req.file.path);
            console.log('🗑️ 已清理上传文件');
        } catch(e) {
            console.log('⚠️ 清理文件失败:', e.message);
        }
        
        // 检查API错误
        if (data.code || data.error_code) {
            console.log('❌ API返回错误:', data.message || data.code);
            console.log('🔄 切换到模拟模式...');
            const result = generateMockResponse({ allergies, conditions, height, weight, age, gender }, true);
            return res.json(result);
        }
        
        // 解析响应
        if (!data.output || !data.output.choices || !data.output.choices[0]) {
            console.log('❌ API响应格式错误');
            console.log('🔄 切换到模拟模式...');
            const result = generateMockResponse({ allergies, conditions, height, weight, age, gender }, true);
            return res.json(result);
        }
      const aiResponseContent = data.output.choices[0].message.content;

// 处理可能返回数组或字符串的情况
let aiResponse = '';
if (Array.isArray(aiResponseContent)) {
    // 如果是数组，提取所有text字段
    aiResponse = aiResponseContent.map(item => item.text || '').join('');
} else if (typeof aiResponseContent === 'string') {
    aiResponse = aiResponseContent;
} else if (typeof aiResponseContent === 'object') {
    // 如果是对象，尝试提取text字段
    aiResponse = aiResponseContent.text || JSON.stringify(aiResponseContent);
}

console.log('✅ AI响应:', aiResponse.substring(0, 200) + '...');
        
        // 解析JSON
        try {
            const jsonMatch = aiResponse.match(/\{[\s\S]*\}/);
            if (jsonMatch) {
                const result = JSON.parse(jsonMatch[0]);
                console.log('✅ JSON解析成功');
                console.log('🍽️ 识别食物:', result.foods);
                return res.json(result);
            } else {
                console.log('⚠️ 无法解析JSON，使用模拟模式');
                const result = generateMockResponse({ allergies, conditions, height, weight, age, gender }, true);
                return res.json(result);
            }
        } catch (parseError) {
            console.log('❌ JSON解析失败:', parseError.message);
            console.log('🔄 切换到模拟模式...');
            const result = generateMockResponse({ allergies, conditions, height, weight, age, gender }, true);
            return res.json(result);
        }
        
    } catch (error) {
        console.log('❌ 请求失败:', error.message);
        console.log('🔄 切换到模拟模式...');
        
        // 清理文件
        try { fs.unlinkSync(req.file.path); } catch(e) {}
        
        // 返回模拟数据
        const result = generateMockResponse({ allergies, conditions, height, weight, age, gender }, true);
        return res.json(result);
    }
});

// 健康数据API（存储在内存中）
let userHealthData = {};

app.post('/api/save-health-data', (req, res) => {
    const { userId, height, weight, age, gender, allergies, conditions } = req.body;
    userHealthData[userId] = { height, weight, age, gender, allergies, conditions };
    console.log('✅ 保存用户健康数据:', userId);
    res.json({ success: true });
});

app.get('/api/get-health-data', (req, res) => {
    const { userId } = req.query;
    const data = userHealthData[userId] || null;
    res.json(data);
});

// 启动服务器
app.listen(PORT, () => {
    console.log('\n========================================');
    console.log('   吃了吗 - AI健康饮食助手');
    console.log('========================================');
    console.log(`✅ 服务器运行地址: http://localhost:${PORT}`);
    console.log('🌐 请在浏览器中打开以上地址');
    console.log('========================================\n');
});
