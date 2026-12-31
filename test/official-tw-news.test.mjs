import assert from 'node:assert/strict';
import test from 'node:test';
import { extractProductNames, isMerchandiseAnnouncement } from '../scripts/official-tw-news.mjs';

test('extracts distinct physical merchandise names from an official announcement', () => {
  assert.deepEqual(
    extractProductNames('凡購買套餐可獲得「山山兔」海苔、遊戲虛寶卡及角色閃色徽章；另有主題日限定「磁吸壓克力吊飾」。'),
    ['磁吸壓克力吊飾', '角色閃色徽章', '山山兔海苔', '遊戲虛寶卡'],
  );
});

test('accepts a physical collaboration and rejects a virtual-only collaboration', () => {
  assert.equal(isMerchandiseAnnouncement({ title: '聯名活動', brief: '限量周邊與貼紙' }), true);
  assert.equal(isMerchandiseAnnouncement({ title: '聯動活動', brief: '時裝商店限時販售' }), false);
});
