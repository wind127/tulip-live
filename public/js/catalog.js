// Shared by the local service, stage, desk and audience. Gift IDs are local simulation IDs.
export const GIFTS = [
  ['love', '爱你哟', '双熊跳舞', '两只熊跳一段双人舞'],
  ['shades', '墨镜', '跟我做', '戴上墨镜，跟着节拍摆动'],
  ['ticket', '人气票', '点歌', '获得一张点歌票，发送「点歌+歌名」'],
  ['belly', '小心心', '揉揉肚肚', '小熊捧着肚子笑出爱心'],
  ['swap', '啤酒', '更换性别', '切换小熊造型与蝴蝶结'],
  ['magic', '棒棒糖', '熊熊变身', '变身成兔兔、小猫或恢复小熊'],
  ['banana', '玫瑰', '扔香蕉皮', '向同伴扔出香蕉皮，滑倒后自动归队'],
  ['outfit', '仙女棒', '全员变装', '全队轮换运动衫、围巾、背带裤和常服'],
  ['solo', '啵啵', '出列耍帅', '离开队列，到场中央亮相'],
  ['lead', '亲亲', '前排领队', '移至第一排并戴上队长皇冠'],
  ['hook', '小衣架', '挂上衣架', '小熊参加 30 秒的衣架挑战'],
  ['save', '心疼', '解救小熊', '缩短衣架等待时间 20 秒'],
].map(([id, name, action, help]) => ({ id, name, action, help }));
export const GIFT = Object.fromEntries(GIFTS.map((g) => [g.id, g]));
export const OUTFITS = ['日常', '运动衫', '小围巾', '背带裤'];
export const FORMS = ['小熊', '小兔', '小猫'];
export const OPTIONS = {
  target: 2000,
  duration: 240,
  laps: 1,
  ticket: true,
  tags: true,
  hints: true,
  effects: true,
  chat: false,
};
export const CAPACITY = 72;
export const QUEUE_LIMIT = 12;
export const DEMO_NAMES = [
  '麦芽糖',
  '小团子',
  '七喜',
  '白桃乌龙',
  '山竹',
  '橘子汽水',
  '薄荷',
  '阿卷',
  '豆乳',
  '小禾',
  '风铃',
  '山茶',
  '可颂',
  '毛毛',
  '布丁',
  '喵呜',
  '土豆',
  '小鹿',
  '西瓜',
  '椰子',
  '糯糯',
  '豆沙',
  '桃酥',
  '星星',
  '青柠',
  '小北',
  '贝贝',
  '果冻',
  '红茶',
  '咕咕',
  '米米',
  '小河豚',
  '小满',
];
export function demoActor(index) {
  return {
    id: 'sample-' + index,
    name:
      DEMO_NAMES[index % DEMO_NAMES.length] +
      (index >= DEMO_NAMES.length ? Math.floor(index / DEMO_NAMES.length) + 1 : ''),
    skin: [0, 3, 5].includes(index % 7) ? 'milk' : 'cocoa',
  };
}
// Each original score has 16 bars, 8 eighth notes per bar, repeated once with a variation.
export const SCORE_META = [
  ['tulips', '郁金香跑操', 124],
  ['porch', '午后阳台', 88],
  ['cloud', '一口云朵', 104],
  ['soda', '橘子汽水', 116],
  ['swing', '双熊摇摆', 110],
  ['cake', '草莓蛋糕', 100],
  ['rain', '听雨', 80],
  ['party', '出发吧', 128],
  ['night', '晚安星球', 72],
  ['sun', '晒太阳', 108],
  ['river', '风吹小河', 92],
  ['picnic', '草地野餐', 120],
];
export const ORIGINALS = SCORE_META.map(([id, title, bpm]) => ({
  id,
  title,
  bpm,
  duration: Math.round((128 * 60000) / bpm),
  source: 'score',
}));
export const SCENES = { room: '双熊客厅', run: '郁金香跑操', finish: '跑操合影' };
export function mmss(ms) {
  const sec = Math.max(0, Math.ceil(ms / 1000));
  return String(Math.floor(sec / 60)).padStart(2, '0') + ':' + String(sec % 60).padStart(2, '0');
}
export function raceStatus(state, now = state.now) {
  const race = state.race;
  if (!race) return { fraction: 0, percent: 0, lap: 1, left: 0 };
  const left = Math.max(0, race.end - now),
    fraction = race.end === race.start ? 1 : Math.max(0, 1 - left / (race.end - race.start));
  return {
    fraction,
    percent: Math.floor(fraction * 100),
    lap: Math.min(race.laps, Math.floor(fraction * race.laps) + 1),
    left,
  };
}
export function elapsedOf(music, now) {
  return music.current ? Math.max(0, music.position + (music.paused ? 0 : now - music.since)) : 0;
}
export function shortText(value, length) {
  const chars = Array.from(String(value));
  return chars.length > length ? chars.slice(0, length - 1).join('') + '…' : chars.join('');
}
