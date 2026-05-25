const fs = require('fs');
const path = require('path');

const dbFile = path.join(__dirname, 'data.json');

const ADJECTIVES = ['温柔的', '勇敢的', '快乐的', '温暖的', '闪亮的', '宁静的', '可爱的', '神秘的', '阳光的', '星光的', '梦幻的', '甜蜜的'];
const NOUNS = ['小熊', '星星', '月亮', '太阳', '云朵', '彩虹', '蝴蝶', '精灵', '使者', '旅人', '诗人', '画家'];
const COLORS = ['#FF6B6B', '#4ECDC4', '#45B7D1', '#96CEB4', '#FFEAA7', '#DDA0DD', '#98D8C8', '#F7DC6F', '#BB8FCE', '#85C1E9'];

const WISH_EXPIRE_DAYS = 7;

const defaultData = {
  users: [],
  wishes: [],
  reviews: [],
  nextWishId: 1,
  nextReviewId: 1
};

function generateNickname() {
  const adj = ADJECTIVES[Math.floor(Math.random() * ADJECTIVES.length)];
  const noun = NOUNS[Math.floor(Math.random() * NOUNS.length)];
  const num = Math.floor(Math.random() * 1000);
  return `${adj}${noun}${num}`;
}

function generateColor() {
  return COLORS[Math.floor(Math.random() * COLORS.length)];
}

function loadData() {
  if (!fs.existsSync(dbFile)) {
    return { ...defaultData };
  }
  
  try {
    const content = fs.readFileSync(dbFile, 'utf-8');
    const parsed = JSON.parse(content);
    return {
      users: parsed.users || [],
      wishes: parsed.wishes || [],
      reviews: parsed.reviews || [],
      nextWishId: parsed.nextWishId || 1,
      nextReviewId: parsed.nextReviewId || 1
    };
  } catch (error) {
    console.error('Failed to load database:', error);
    return { ...defaultData };
  }
}

function saveData(data) {
  try {
    const content = JSON.stringify(data, null, 2);
    fs.writeFileSync(dbFile, content, 'utf-8');
    return true;
  } catch (error) {
    console.error('Failed to save database:', error);
    return false;
  }
}

function createSampleData(data) {
  if (data.users.length === 0) {
    const sampleUsers = [
      { id: 'sample-user-1', nickname: '心愿使者', avatar_color: '#FF6B6B', latitude: 39.9042, longitude: 116.4074, created_at: new Date().toISOString() },
      { id: 'sample-user-2', nickname: '温暖阳光', avatar_color: '#4ECDC4', latitude: 31.2304, longitude: 121.4737, created_at: new Date().toISOString() },
      { id: 'sample-user-3', nickname: '星光闪耀', avatar_color: '#45B7D1', latitude: 22.5431, longitude: 114.0579, created_at: new Date().toISOString() },
    ];
    
    data.users = sampleUsers;

    const sampleWishes = [
      {
        id: data.nextWishId++,
        user_id: 'sample-user-1',
        title: '希望有人能教我弹一首简单的钢琴曲',
        description: '一直想学钢琴但没有基础，希望有人能通过视频或语音教我弹一首《小星星》就好，不需要太专业，能让我体验一下就满足了。',
        category: '学习',
        status: 'open',
        latitude: 39.9042,
        longitude: 116.4074,
        matched_user_id: null,
        completed_proof: null,
        created_at: new Date(Date.now() - 86400000).toISOString(),
        updated_at: new Date(Date.now() - 86400000).toISOString(),
        completed_at: null
      },
      {
        id: data.nextWishId++,
        user_id: 'sample-user-2',
        title: '想要一杯热奶茶的温暖',
        description: '今天心情不太好，希望能收到一杯热奶茶的惊喜。不用太贵，普通的珍珠奶茶就好，来自陌生人的关心会让我很感动。',
        category: '生活',
        status: 'open',
        latitude: 31.2304,
        longitude: 121.4737,
        matched_user_id: null,
        completed_proof: null,
        created_at: new Date(Date.now() - 72000000).toISOString(),
        updated_at: new Date(Date.now() - 72000000).toISOString(),
        completed_at: null
      },
      {
        id: data.nextWishId++,
        user_id: 'sample-user-3',
        title: '寻找一位能一起练习英语口语的伙伴',
        description: '准备雅思考试，口语是短板。希望找一个同样在练习英语的伙伴，每周线上练习1-2次，互相鼓励进步。',
        category: '学习',
        status: 'open',
        latitude: 22.5431,
        longitude: 114.0579,
        matched_user_id: null,
        completed_proof: null,
        created_at: new Date(Date.now() - 36000000).toISOString(),
        updated_at: new Date(Date.now() - 36000000).toISOString(),
        completed_at: null
      },
      {
        id: data.nextWishId++,
        user_id: 'sample-user-1',
        title: '希望有人能帮我PS一张全家福',
        description: '家人分居两地，很少能聚在一起拍全家福。我有各自的照片，希望有人能帮我合成一张温馨的全家福，作为母亲节的礼物。',
        category: '技能',
        status: 'open',
        latitude: 39.9042,
        longitude: 116.4074,
        matched_user_id: null,
        completed_proof: null,
        created_at: new Date(Date.now() - 10800000).toISOString(),
        updated_at: new Date(Date.now() - 10800000).toISOString(),
        completed_at: null
      },
      {
        id: data.nextWishId++,
        user_id: 'sample-user-2',
        title: '想听一首专门为我唱的歌',
        description: '生日快到了，希望能收到一首来自陌生人的祝福歌。什么歌都可以，只要是真诚的就好，这会是我今年最特别的生日礼物。',
        category: '情感',
        status: 'open',
        latitude: 31.2304,
        longitude: 121.4737,
        matched_user_id: null,
        completed_proof: null,
        created_at: new Date(Date.now() - 7200000).toISOString(),
        updated_at: new Date(Date.now() - 7200000).toISOString(),
        completed_at: null
      },
      {
        id: data.nextWishId++,
        user_id: 'sample-user-3',
        title: '求推荐几本好书',
        description: '最近书荒了，希望有人能推荐几本你觉得值得一读的书。最好能简单说说推荐理由，让我知道为什么值得读。',
        category: '生活',
        status: 'open',
        latitude: 22.5431,
        longitude: 114.0579,
        matched_user_id: null,
        completed_proof: null,
        created_at: new Date(Date.now() - 3600000).toISOString(),
        updated_at: new Date(Date.now() - 3600000).toISOString(),
        completed_at: null
      }
    ];

    data.wishes = sampleWishes;
    console.log('Sample data inserted');
  }
}

let saveTimer = null;
let isDirty = false;

async function initDb() {
  const data = loadData();
  createSampleData(data);
  saveData(data);

  const db = {
    get users() { return data.users; },
    get wishes() { return data.wishes; },
    get reviews() { return data.reviews; },
    get nextWishId() { return data.nextWishId; },
    set nextWishId(value) { data.nextWishId = value; },
    get nextReviewId() { return data.nextReviewId; },
    set nextReviewId(value) { data.nextReviewId = value; },
    generateNickname,
    generateColor,
    markDirty: () => {
      isDirty = true;
      if (saveTimer) {
        clearTimeout(saveTimer);
      }
      saveTimer = setTimeout(() => {
        saveData(data);
        isDirty = false;
        saveTimer = null;
      }, 100);
    },
    read: async () => {
      const loaded = loadData();
      data.users = loaded.users;
      data.wishes = loaded.wishes;
      data.reviews = loaded.reviews;
      data.nextWishId = loaded.nextWishId;
      data.nextReviewId = loaded.nextReviewId;
    },
    write: async () => {
      saveData(data);
      isDirty = false;
    }
  };

  return db;
}

module.exports = initDb;
