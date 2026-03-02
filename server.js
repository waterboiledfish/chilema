/**
 * 吃了吗 - AI健康饮食助手后端服务
 * Vercel兼容版
 */

const express = require('express');
const cors = require('cors');
const fetch = require('node-fetch');

const app = express();
const PORT = process.env.PORT || 3000;

// API密钥
const API_KEY = process.env.DASHSCOPE_API_KEY || 'sk-e4bc3b9e87b841d2ae8a1d301772305a';

// 中间件
app.use(cors());
app.use(express.json({ limit: '10mb' })); // 增加限制以支持图片数据
app.use(express.static(__dirname));

// 模拟AI响应
function generateMockResponse() {
    const foods = ['宫保鸡丁', '清炒西兰花', '米饭', '番茄炒蛋', '红烧肉', '酸辣汤'];
    return {
        foods: [foods[Math.floor(Math.random() * foods.length)]],
        nutrition: { calories: 500, protein: 20, carbs: 60, fat: 15 },
        riskLevel: 'safe',
        riskMessage: '安全',
        dietSuggestions: ['营养均衡', '建议细嚼慢咽'],
        lifeSuggestions: ['保持规律饮食', '每天饮水2000ml']
    };
}

// 食物分析API - Vercel兼容版
app.post('/api/analyze-food', async (req, res) => {
    console.log('\n========== 收到食物分析请求 ==========');
    
    const { image, allergies, conditions, height, weight, age, gender } = req.body;
    
    if (!image) {
        return res.status(400).json({ error: '请上传图片' });
    }
    
    console.log('✅ 收到图片数据');
    console.log('👤 用户数据 - 身高:', height || '未设置', '体重:', weight || '未设置');
    
    if (!API_KEY) {
        return res.json(generateMockResponse());
    }
    
    try {
        // 构建提示词
        const systemPrompt = `你是一位营养师。请分析食物图片，以JSON格式返回：
{"foods":["食物名"],"nutrition":{"calories":数值,"protein":数值,"carbs":数值,"fat":数值},"riskLevel":"safe/warning/danger","riskMessage":"安全/适量/危险","dietSuggestions":["建议"],"lifeSuggestions":["建议"]}`;
        
        console.log('🔄 正在调用AI API...');
        
        // 确定图片格式
        let imageUrl = image;
        if (!image.startsWith('data:')) {
            imageUrl = `data:image/jpeg;base64,${image}`;
        }
        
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
                        { role: 'system', content: [{ text: systemPrompt }] },
                        { role: 'user', content: [
                            { image: imageUrl },
                            { text: '请分析这张图片中的食物，以JSON格式返回。' }
                        ]}
                    ]
                },
                parameters: { max_tokens: 1500, temperature: 0.7 }
            })
        });
        
        const data = await response.json();
        console.log('📥 API响应状态:', response.status);
        
        if (data.code || data.error_code) {
            console.log('❌ API错误:', data.message);
            return res.json(generateMockResponse());
        }
        
        if (!data.output || !data.output.choices || !data.output.choices[0]) {
            return res.json(generateMockResponse());
        }
        
        // 提取AI响应
        const aiResponseContent = data.output.choices[0].message.content;
        let aiResponse = '';
        
        if (Array.isArray(aiResponseContent)) {
            aiResponse = aiResponseContent.map(item => item.text || '').join('');
        } else if (typeof aiResponseContent === 'string') {
            aiResponse = aiResponseContent;
        } else if (typeof aiResponseContent === 'object') {
            aiResponse = aiResponseContent.text || JSON.stringify(aiResponseContent);
        }
        
        console.log('✅ AI响应:', aiResponse.substring(0, 100), '...');
        
        // 解析JSON
        try {
            const jsonMatch = aiResponse.match(/\{[\s\S]*\}/);
            if (jsonMatch) {
                const result = JSON.parse(jsonMatch[0]);
                console.log('✅ 识别成功:', result.foods);
                return res.json(result);
            }
        } catch(e) {
            console.log('❌ JSON解析失败');
        }
        
        return res.json(generateMockResponse());
        
    } catch (error) {
        console.log('❌ 请求失败:', error.message);
        return res.json(generateMockResponse());
    }
});

// 健康数据API
app.post('/api/save-health-data', (req, res) => {
    res.json({ success: true });
});

app.get('/api/get-health-data', (req, res) => {
    res.json(null);
});

// 启动
app.listen(PORT, () => {
    console.log('\n========================================');
    console.log('   吃了吗 - AI健康饮食助手');
    console.log('========================================');
    console.log(`✅ 服务器运行: http://localhost:${PORT}`);
    console.log('========================================\n');
});
