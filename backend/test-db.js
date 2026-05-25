const { Low } = require('lowdb');
const { JSONFile } = require('lowdb/node');
const path = require('path');
const { v4: uuidv4 } = require('uuid');

const dbFile = path.join(__dirname, 'data.json');

const defaultData = {
  users: [],
  wishes: [],
  reviews: [],
  nextWishId: 1,
  nextReviewId: 1
};

const ADJECTIVES = ['温柔的', '勇敢的', '快乐的', '温暖的', '闪亮的', '宁静的', '可爱的', '神秘的', '阳光的', '星光的', '梦幻的', '甜蜜的'];
const NOUNS = ['小熊', '星星', '月亮', '太阳', '云朵', '彩虹', '蝴蝶', '精灵', '使者', '旅人', '诗人', '画家'];
const COLORS = ['#FF6B6B', '#4ECDC4', '#45B7D1', '#96CEB4', '#FFEAA7', '#DDA0DD', '#98D8C8', '#F7DC6F', '#BB8FCE', '#85C1E9'];

function generateNickname() {
  const adj = ADJECTIVES[Math.floor(Math.random() * ADJECTIVES.length)];
  const noun = NOUNS[Math.floor(Math.random() * NOUNS.length)];
  const num = Math.floor(Math.random() * 1000);
  return `${adj}${noun}${num}`;
}

function generateColor() {
  return COLORS[Math.floor(Math.random() * COLORS.length)];
}

async function test() {
  try {
    console.log('1. Creating adapter...');
    const adapter = new JSONFile(dbFile);
    console.log('2. Creating Low instance...');
    const db = new Low(adapter, defaultData);
    console.log('3. Calling read()...');
    await db.read();
    console.log('4. Read completed, data:', db.data);

    console.log('5. Testing generateNickname()...');
    const nickname = generateNickname();
    console.log('   Nickname:', nickname);

    console.log('6. Testing generateColor()...');
    const color = generateColor();
    console.log('   Color:', color);

    console.log('7. Creating new user...');
    const userId = uuidv4();
    const newUser = {
      id: userId,
      nickname,
      avatar_color: color,
      created_at: new Date().toISOString()
    };
    console.log('   New user:', newUser);

    console.log('8. Pushing to users...');
    db.data.users.push(newUser);

    console.log('9. Calling write()...');
    await db.write();
    console.log('10. Write completed');

    console.log('11. Verification:');
    await db.read();
    console.log('    Users count:', db.data.users.length);

    console.log('\n✅ All tests passed!');
  } catch (error) {
    console.error('\n❌ Test failed:', error);
    console.error(error.stack);
  }
}

test();
