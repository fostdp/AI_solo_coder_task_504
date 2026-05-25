const { resetTestData } = require('../server');

beforeEach(() => {
  resetTestData();
});

afterAll(() => {
  resetTestData();
});
