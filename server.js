const express = require("express");
const OpenAI = require("openai");
const path = require("path");
const fs = require("fs");

require("dotenv").config();

const app = express();
const port = process.env.PORT || 3000;

app.use(express.json({ limit: "1mb" }));
app.use(express.static(path.join(__dirname, "public")));

const openai = new OpenAI({
    apiKey: process.env.OPENAI_API_KEY
});

const RECENT_TOPIC_LIMIT = 6;
const dataDir = path.join(__dirname, "data");
const recentTopicFilePath = path.join(dataDir, "recent-diary-topics.json");

const DIARY_TOPICS = [
    "去电影院看电影",
    "去公园划船",
    "去公园放风筝",
    "去动物园看动物",
    "去水族馆看鱼",
    "去图书馆借书",
    "去博物馆参观",
    "去科技馆参观",
    "去超市买东西",
    "去菜市场买菜",
    "去花店买花",
    "去蛋糕店买蛋糕",
    "去书店看书",
    "去游乐场玩",
    "去海边玩沙子",
    "去山上散步",
    "去湖边看风景",
    "去农场摘水果",
    "去草地野餐",
    "去公园散步",
    "春天看花",
    "夏天吃西瓜",
    "秋天捡树叶",
    "冬天下雪",
    "堆雪人",
    "看彩虹",
    "看月亮",
    "看星星",
    "下雨天打伞",
    "雨后踩水坑",
    "打伞回家",
    "坐公交车",
    "坐地铁",
    "坐火车",
    "骑自行车",
    "上学路上",
    "放学回家",
    "在教室上课",
    "和同学做游戏",
    "和同学分享零食",
    "老师讲故事",
    "参加升旗仪式",
    "参加运动会",
    "跳绳比赛",
    "踢足球",
    "打篮球",
    "跑步",
    "游泳",
    "画画",
    "做手工",
    "唱歌",
    "弹琴",
    "搭积木",
    "做作业",
    "整理书包",
    "整理房间",
    "帮妈妈扫地",
    "帮爸爸洗车",
    "帮家人洗碗",
    "帮妈妈浇花",
    "种小树",
    "照顾小猫",
    "照顾小狗",
    "观察小鸟",
    "喂金鱼",
    "看小兔子",
    "和小狗散步",
    "早餐吃包子",
    "午饭吃面条",
    "晚饭吃饺子",
    "做饼干",
    "吃水果",
    "喝牛奶",
    "过生日",
    "吹生日蜡烛",
    "过春节",
    "贴春联",
    "看烟花",
    "收到礼物",
    "给朋友送礼物",
    "和爷爷奶奶聊天",
    "和爸爸妈妈散步",
    "和朋友玩捉迷藏",
    "和朋友一起画画",
    "第一次自己买东西",
    "第一次做家务",
    "一次开心的旅行",
    "一次难忘的周末",
    "一次快乐的户外活动",
    "一次有趣的观察"
];

let recentDiaryTopicRecords = loadRecentDiaryTopicRecords();

app.post("/api/generate-diary", async function(req, res) {
    try {
        if (!process.env.OPENAI_API_KEY) {
            return res.status(500).json({
                ok: false,
                error: "服务器没有设置 OPENAI_API_KEY。"
            });
        }

        const wordRange = normalizeWordRange(req.body && req.body.wordRange);
        const selectedTopic = pickDiaryTopic();
        const diaryText = await generateDiaryText(wordRange, selectedTopic);
        const imageUrl = await generateDiaryImage(diaryText, selectedTopic);

        rememberDiaryTopic(selectedTopic);

        return res.json({
            ok: true,
            text: diaryText,
            topic: selectedTopic,
            wordRange: wordRange.label,
            imageUrl: imageUrl
        });
    } catch (err) {
        console.error("Generate diary failed:", err);

        return res.status(500).json({
            ok: false,
            error: "生成失败，请稍后再试。"
        });
    }
});

app.listen(port, function() {
    console.log("DiaryGenerator running on http://localhost:" + port);
});

function normalizeWordRange(value) {
    const ranges = {
        "30-50": { label: "30-50字", min: 30, max: 50 },
        "50-70": { label: "50-70字", min: 50, max: 70 },
        "70-90": { label: "70-90字", min: 70, max: 90 },
        "90-120": { label: "90-120字", min: 90, max: 120 }
    };

    if (value && ranges[value]) {
        return ranges[value];
    }

    return ranges["50-70"];
}

function getRecentDiaryTopics() {
    return recentDiaryTopicRecords.map(function(record) {
        return record.topic;
    });
}

function getPacificTimestamp() {
    const now = new Date();

    const pacificParts = new Intl.DateTimeFormat("en-US", {
        timeZone: "America/Los_Angeles",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        hour12: false
    }).formatToParts(now);

    const values = {};

    pacificParts.forEach(function(part) {
        values[part.type] = part.value;
    });

    return values.year + "-" +
        values.month + "-" +
        values.day + "T" +
        values.hour + ":" +
        values.minute + ":" +
        values.second + "-07:00";
}

function loadRecentDiaryTopicRecords() {
    try {
        if (!fs.existsSync(recentTopicFilePath)) {
            return [];
        }

        const raw = fs.readFileSync(recentTopicFilePath, "utf8");
        const parsed = JSON.parse(raw);

        if (!Array.isArray(parsed)) {
            return [];
        }

        const records = parsed.map(function(item) {
            if (typeof item === "string") {
                return {
                    topic: item,
                    createdAt: null
                };
            }

            if (item && typeof item.topic === "string") {
                return {
                    topic: item.topic,
                    createdAt: item.createdAt || null
                };
            }

            return null;
        }).filter(function(record) {
            return record && DIARY_TOPICS.indexOf(record.topic) >= 0;
        });

        return records.slice(-RECENT_TOPIC_LIMIT);
    } catch (err) {
        console.error("Load recent diary topic records failed:", err);
        return [];
    }
}

function saveRecentDiaryTopicRecords() {
    try {
        if (!fs.existsSync(dataDir)) {
            fs.mkdirSync(dataDir, { recursive: true });
        }

        fs.writeFileSync(
            recentTopicFilePath,
            JSON.stringify(recentDiaryTopicRecords, null, 2),
            "utf8"
        );
    } catch (err) {
        console.error("Save recent diary topic records failed:", err);
    }
}

function pickDiaryTopic() {
    const recentTopics = getRecentDiaryTopics();

    const availableTopics = DIARY_TOPICS.filter(function(topic) {
        return recentTopics.indexOf(topic) < 0;
    });

    const topicPool = availableTopics.length > 0 ? availableTopics : DIARY_TOPICS;
    const index = Math.floor(Math.random() * topicPool.length);

    return topicPool[index];
}

function rememberDiaryTopic(topic) {
    if (!topic) {
        return;
    }

    recentDiaryTopicRecords = recentDiaryTopicRecords.filter(function(record) {
        return record.topic !== topic;
    });

    recentDiaryTopicRecords.push({
        topic: topic,
        createdAt: getPacificTimestamp()
    });

    while (recentDiaryTopicRecords.length > RECENT_TOPIC_LIMIT) {
        recentDiaryTopicRecords.shift();
    }

    saveRecentDiaryTopicRecords();
}

async function generateDiaryText(wordRange, selectedTopic) {
    const modelName = process.env.OPENAI_MODEL || "gpt-4.1-mini";
    const recentTopics = getRecentDiaryTopics();
    const recentTopicText = recentTopics.length > 0 ? recentTopics.join("、") : "无";

    const prompt =
        "请为一张小学低年级“看图写日记”练习纸生成一段中文日记正文。\n\n" +
        "本次指定主题：" + selectedTopic + "\n" +
        "最近已经生成过的主题：" + recentTopicText + "\n\n" +
        "要求：\n" +
        "1. 只输出日记正文，不要标题，不要解释，不要拼音。\n" +
        "2. 语言简单、自然、适合小学低年级学生。\n" +
        "3. 内容积极、温暖、日常，不要出现危险、暴力、恐怖、成人内容。\n" +
        "4. 字数尽量控制在 " + wordRange.label + " 左右。\n" +
        "5. 如果自然写完后比给定范围多几个字，没关系，不要为了严格卡字数而强行截断日记，也不要让句子变得不自然。\n" +
        "6. 日记要有完整情境，可以包含时间、地点、人物、做了什么、心情。\n" +
        "7. 请围绕“" + selectedTopic + "”来写，不要改成最近已经生成过的主题。\n" +
        "8. 内容要像孩子自己的日记，句子不要太复杂。\n\n" +
        "请直接输出一段自然的中文日记正文。";

    const response = await openai.responses.create(
        {
            model: modelName,
            input: prompt
        },
        {
            timeout: 45000
        }
    );

    const text = response.output_text || "";
    const cleaned = cleanDiaryText(text);

    if (cleaned) {
        return cleaned;
    }

    return getFallbackDiary(selectedTopic);
}

async function generateDiaryImage(diaryText, topic) {
    const imageModelName = process.env.OPENAI_IMAGE_MODEL || "gpt-image-1-mini";
    const imageSize = process.env.OPENAI_IMAGE_SIZE || "1536x1024";
    const imageQuality = process.env.OPENAI_IMAGE_QUALITY || "low";

    const imagePrompt =
        "请根据下面的中文儿童日记内容，生成一张适合小学低年级“看图写日记”的温暖插图。\n\n" +
        "主题：" + topic + "\n" +
        "日记：" + diaryText + "\n\n" +
        "图片要求：\n" +
        "1. 儿童绘本风格，温暖、明亮、干净。\n" +
        "2. 画面适合小学生写日记练习。\n" +
        "3. 不要出现文字、拼音、标题、水印、标志。\n" +
        "4. 不要出现危险、暴力、恐怖、成人内容。\n" +
        "5. 画面要能清楚表达日记里的主要场景。";

    const response = await openai.images.generate(
        {
            model: imageModelName,
            prompt: imagePrompt,
            size: imageSize,
            quality: imageQuality,
            n: 1
        },
        {
            timeout: 90000
        }
    );

    if (response.data && response.data.length > 0) {
        if (response.data[0].b64_json) {
            return "data:image/png;base64," + response.data[0].b64_json;
        }

        if (response.data[0].url) {
            return response.data[0].url;
        }
    }

    throw new Error("图片生成失败。");
}

function cleanDiaryText(text) {
    if (!text) {
        return "";
    }

    let cleaned = text
        .replace(/^日记正文[:：]/, "")
        .replace(/^正文[:：]/, "")
        .replace(/^题目[:：].*$/gm, "")
        .replace(/\r/g, "")
        .replace(/\n+/g, "")
        .replace(/\s+/g, "")
        .replace(/^["“”]+/, "")
        .replace(/["“”]+$/, "")
        .trim();

    if (!cleaned) {
        return "";
    }

    if (!/[。！？]$/.test(cleaned)) {
        cleaned += "。";
    }

    return cleaned;
}

function getFallbackDiary(topic) {
    const fallbackMap = {
        "去电影院看电影": "今天，爸爸妈妈带我去电影院看电影。电影院里很大，椅子也很舒服。电影里的小动物很可爱，我看得很开心。回家的路上，我还一直想着电影里的故事。",
        "去公园划船": "今天，爸爸带我去公园划船。小船在湖面上慢慢地走，水里还有小鱼游来游去。微风吹在脸上很舒服。我觉得今天真快乐。",
        "去公园放风筝": "今天，天气很好，我和妈妈去公园放风筝。风筝飞得高高的，好像在和白云打招呼。我拉着线跑来跑去，心里特别高兴。",
        "去动物园看动物": "今天，我们去动物园看动物。我看见了长颈鹿、猴子和大象。小猴子跳来跳去，样子很可爱。我喜欢今天的动物园之行。"
    };

    if (topic && fallbackMap[topic]) {
        return fallbackMap[topic];
    }

    return "今天，我和爸爸妈妈一起出去玩。天气很好，路边的花开得很漂亮。我们一边走一边聊天，还看到了许多有趣的东西。今天真是开心的一天。";
}