const http = require('http');

function request(options, body = null) {
  return new Promise((resolve, reject) => {
    const req = http.request(options, (res) => {
      let data = '';
      res.on('data', (chunk) => {
        data += chunk;
      });
      res.on('end', () => {
        try {
          const parsed = data ? JSON.parse(data) : null;
          resolve({ status: res.statusCode, data: parsed, raw: data });
        } catch (e) {
          resolve({ status: res.statusCode, data: null, raw: data });
        }
      });
    });

    req.on('error', reject);

    if (body) {
      req.write(JSON.stringify(body));
    }
    req.end();
  });
}

function makeOptions(path, method = 'GET') {
  return {
    hostname: 'localhost',
    port: 5000,
    path: path,
    method: method,
    headers: {
      'Content-Type': 'application/json'
    }
  };
}

async function runTests() {
  console.log('='.repeat(60));
  console.log('   End-to-End API Tests');
  console.log('='.repeat(60));
  console.log('');

  try {
    console.log('Step 1: Testing health check...');
    const healthRes = await request(makeOptions('/api/health'));
    console.log(`  Status: ${healthRes.status}`);
    console.log(`  Response: ${healthRes.raw}`);
    if (healthRes.status !== 200) throw new Error('Health check failed');
    console.log('  ✅ Health check passed\n');

    console.log('Step 2: Registering user 1...');
    const user1Res = await request(makeOptions('/api/users/register', 'POST'), {});
    console.log(`  Status: ${user1Res.status}`);
    console.log(`  Response: ${user1Res.raw}`);
    if (user1Res.status !== 200) throw new Error('User 1 registration failed');
    const user1 = user1Res.data;
    console.log(`  ✅ User 1 registered: ${user1.nickname}\n`);

    console.log('Step 3: Registering user 2...');
    const user2Res = await request(makeOptions('/api/users/register', 'POST'), {});
    console.log(`  Status: ${user2Res.status}`);
    console.log(`  Response: ${user2Res.raw}`);
    if (user2Res.status !== 200) throw new Error('User 2 registration failed');
    const user2 = user2Res.data;
    console.log(`  ✅ User 2 registered: ${user2.nickname}\n`);

    console.log('Step 4: User 1 posting a wish...');
    const wishRes = await request(makeOptions('/api/wishes', 'POST'), {
      user_id: user1.id,
      title: '测试心愿：希望有人能帮我学习编程',
      description: '我是一个编程新手，希望有人能指导我学习JavaScript的基础知识。每天30分钟就好，持续一周。',
      category: '学习'
    });
    console.log(`  Status: ${wishRes.status}`);
    console.log(`  Response: ${JSON.stringify(wishRes.data)}`);
    if (wishRes.status !== 201) throw new Error('Wish creation failed');
    const wish = wishRes.data;
    console.log(`  ✅ Wish created: ${wish.title}\n`);

    console.log('Step 5: Getting open wishes list...');
    const listRes = await request(makeOptions('/api/wishes?status=open'));
    console.log(`  Status: ${listRes.status}`);
    console.log(`  Total wishes: ${listRes.data?.total}`);
    console.log(`  Wishes count: ${listRes.data?.wishes?.length}`);
    if (listRes.status !== 200) throw new Error('Wish list failed');
    console.log('  ✅ Wish list retrieved\n');

    console.log('Step 6: Getting wish details...');
    const detailRes = await request(makeOptions(`/api/wishes/${wish.id}`));
    console.log(`  Status: ${detailRes.status}`);
    console.log(`  Wish: ${detailRes.data?.title}`);
    console.log(`  Status: ${detailRes.data?.status}`);
    if (detailRes.status !== 200) throw new Error('Wish detail failed');
    console.log('  ✅ Wish details retrieved\n');

    console.log('Step 7: User 2 claiming the wish...');
    const matchRes = await request(makeOptions(`/api/wishes/${wish.id}/match`, 'POST'), {
      user_id: user2.id
    });
    console.log(`  Status: ${matchRes.status}`);
    console.log(`  New status: ${matchRes.data?.status}`);
    if (matchRes.status !== 200) throw new Error('Wish match failed');
    if (matchRes.data?.status !== 'matched') throw new Error('Wish status not updated to matched');
    console.log('  ✅ Wish claimed by user 2\n');

    console.log('Step 8: Getting stats...');
    const statsRes = await request(makeOptions('/api/wishes/stats'));
    console.log(`  Status: ${statsRes.status}`);
    console.log(`  Stats: total=${statsRes.data?.total}, open=${statsRes.data?.open}, completed=${statsRes.data?.completed}`);
    if (statsRes.status !== 200) throw new Error('Stats failed');
    console.log('  ✅ Stats retrieved\n');

    console.log('Step 9: Random wish (excluding user 1)...');
    const randomRes = await request(makeOptions(`/api/wishes/random?excludeUserId=${user1.id}`));
    console.log(`  Status: ${randomRes.status}`);
    if (randomRes.data) {
      console.log(`  Random wish: ${randomRes.data?.title}`);
    }
    console.log('  ✅ Random wish test passed\n');

    console.log('Step 10: Getting user 1 profile...');
    const user1ProfileRes = await request(makeOptions(`/api/users/${user1.id}`));
    console.log(`  Status: ${user1ProfileRes.status}`);
    console.log(`  Nickname: ${user1ProfileRes.data?.nickname}`);
    console.log(`  Stats: posted=${user1ProfileRes.data?.stats?.postedWishes}, fulfilled=${user1ProfileRes.data?.stats?.fulfilledWishes}`);
    if (user1ProfileRes.status !== 200) throw new Error('User profile failed');
    console.log('  ✅ User profile retrieved\n');

    console.log('Step 11: Updating user 1 nickname...');
    const updateRes = await request(makeOptions(`/api/users/${user1.id}`, 'PUT'), {
      nickname: '测试用户一号'
    });
    console.log(`  Status: ${updateRes.status}`);
    console.log(`  New nickname: ${updateRes.data?.nickname}`);
    if (updateRes.status !== 200) throw new Error('User update failed');
    console.log('  ✅ User nickname updated\n');

    console.log('Step 12: Getting categories...');
    const catRes = await request(makeOptions('/api/wishes/categories'));
    console.log(`  Status: ${catRes.status}`);
    console.log(`  Categories: ${catRes.raw}`);
    if (catRes.status !== 200) throw new Error('Categories failed');
    console.log('  ✅ Categories retrieved\n');

    console.log('='.repeat(60));
    console.log('   All tests passed! 🎉');
    console.log('='.repeat(60));

  } catch (error) {
    console.error('\n' + '='.repeat(60));
    console.error('   Test failed! ❌');
    console.error('='.repeat(60));
    console.error('Error:', error.message);
    console.error(error.stack);
    process.exit(1);
  }
}

runTests();
