import type { BlockedPlacementReason, Locale } from '../../shared/types';
import type {
  HouseTranslation,
  SceneTranslation,
  TranslationBundle,
} from '../../shared/i18n/types';
import type { AnyHouseId } from './HouseSigil';

/** Clean `{placeholder}` string formatter */
export function tpl(
  template: string,
  vars?: Record<string, string | number | undefined | null>
): string {
  if (!vars) return template;
  return template.replace(/\{(\w+)\}/g, (_, key: string) => {
    const val = vars[key];
    return val === undefined || val === null ? '' : String(val);
  });
}

export type MapScaleId = 'standard_19' | 'extended_30' | 'grand_37';

export interface ExpansionUiStrings {
  playersCountUnit: (n: number) => string;
  aiCountUnit: (n: number) => string;
  mapScaleLabel: string;
  mapScales: Record<
    MapScaleId,
    { label: string; badge: string; hexCountLabel: string }
  >;
  specialBuildBadge: string;
  specialBuildSelfPrompt: string;
  specialBuildOtherPrompt: (player: string) => string;
  endSpecialBuildBtn: string;
  advancedOptions: string;
  lanTooltip: string;
  compactLang: string;
  tarotMyHandTab: string;
  tarotGalleryTab: string;
  harborUnlockedCharters: string;
  harborOwnedBadge: string;
  harborLockedHint: string;
  harborInlandRate: string;
  harborTradeNowBtn: string;
  monopolyDecreeTitle: string;
  blockedPlacement: Record<BlockedPlacementReason, string>;
  numberDisplayToggleTooltip: string;
  playModeEyebrow: string;
  hexInspectorEyebrow: string;
  rollDiceShort: string;
}

const EXPANSION_STRINGS: Record<Locale, ExpansionUiStrings> = {
  'zh-TW': {
    playersCountUnit: (n) => `${n} 人局`,
    aiCountUnit: (n) => `${n} 位 AI`,
    mapScaleLabel: '大陸版圖規模',
    mapScales: {
      standard_19: { label: '標準七國島嶼', badge: '3–4 人推薦', hexCountLabel: '19 領地 · 9 海港' },
      extended_30: { label: '擴展維斯特洛', badge: '5–6 人推薦', hexCountLabel: '30 領地 · 11 海港' },
      grand_37: { label: '史詩雙大陸全圖', badge: '7–8 人推薦', hexCountLabel: '37 領地 · 12 海港' },
    },
    specialBuildBadge: '特殊建造階段',
    specialBuildSelfPrompt: '5–8 人局特殊建造階段：你可立即消耗手牌修築道路、封地、主城或購買發展卡，完成後點擊結束特殊建造',
    specialBuildOtherPrompt: (p) => `${p} 正在進行回合間特殊建造…`,
    endSpecialBuildBtn: '完成特殊建造',
    advancedOptions: '進階選項',
    lanTooltip: '區域網路直連網址',
    compactLang: '繁',
    tarotMyHandTab: '持有典藏',
    tarotGalleryTab: '典藏牌庫圖鑑',
    harborUnlockedCharters: '已解鎖海港特權',
    harborOwnedBadge: '已掌控此海港',
    harborLockedHint: '於相鄰沿岸任一頂點建立封地，即可解鎖此海港特權',
    harborInlandRate: '4:1 內陸商隊',
    harborTradeNowBtn: '啟航進行海港交換',
    monopolyDecreeTitle: '鐵金庫徵收令已頒布',
    blockedPlacement: {
      distance_rule: '不可建造：相鄰交叉點已有封地（卡坦距離規則）',
      no_road: '不可建造：需先連接己方道路至此交叉點',
      occupied: '不可建造：此交叉點已有建築',
    },
    numberDisplayToggleTooltip: '邊框銘牌 / 純淨沙盤 (N)',
    playModeEyebrow: '對戰模式',
    hexInspectorEyebrow: '領地微縮檢視',
    rollDiceShort: '擲骰',
  },
  'zh-CN': {
    playersCountUnit: (n) => `${n} 人局`,
    aiCountUnit: (n) => `${n} 位 AI`,
    mapScaleLabel: '大陆版图规模',
    mapScales: {
      standard_19: { label: '标准七国岛屿', badge: '3–4 人推荐', hexCountLabel: '19 领地 · 9 海港' },
      extended_30: { label: '扩展维斯特洛', badge: '5–6 人推荐', hexCountLabel: '30 领地 · 11 海港' },
      grand_37: { label: '史诗双大陆全图', badge: '7–8 人推荐', hexCountLabel: '37 领地 · 12 海港' },
    },
    specialBuildBadge: '特殊建造阶段',
    specialBuildSelfPrompt: '5–8 人局特殊建造阶段：你可立即消耗手牌建造道路、定居点、城市或购买发展卡，完成后点击结束特殊建造',
    specialBuildOtherPrompt: (p) => `${p} 正在进行回合间特殊建造…`,
    endSpecialBuildBtn: '完成特殊建造',
    advancedOptions: '高级选项',
    lanTooltip: '局域网直连地址',
    compactLang: '简',
    tarotMyHandTab: '持有典藏',
    tarotGalleryTab: '典藏牌库图鉴',
    harborUnlockedCharters: '已解锁海港特权',
    harborOwnedBadge: '已掌控此海港',
    harborLockedHint: '在相邻沿岸任一顶点建立定居点，即可解锁此海港特权',
    harborInlandRate: '4:1 内陆商队',
    harborTradeNowBtn: '启航进行海港交换',
    monopolyDecreeTitle: '铁金库征收令已颁布',
    blockedPlacement: {
      distance_rule: '不可建造：相邻交叉点已有封地（卡坦距离规则）',
      no_road: '不可建造：需先连接己方道路至此交叉点',
      occupied: '不可建造：此交叉点已有建筑',
    },
    numberDisplayToggleTooltip: '边框铭牌 / 纯净沙盘 (N)',
    playModeEyebrow: '对战模式',
    hexInspectorEyebrow: '领地微缩检视',
    rollDiceShort: '掷骰',
  },
  en: {
    playersCountUnit: (n) => `${n} Players`,
    aiCountUnit: (n) => `${n} AI`,
    mapScaleLabel: 'Realm Map Scale',
    mapScales: {
      standard_19: { label: 'Standard Island', badge: '3–4P Ideal', hexCountLabel: '19 Hexes · 9 Ports' },
      extended_30: { label: 'Extended Westeros', badge: '5–6P Ideal', hexCountLabel: '30 Hexes · 11 Ports' },
      grand_37: { label: 'Grand Westeros & Essos', badge: '7–8P Ideal', hexCountLabel: '37 Hexes · 12 Ports' },
    },
    specialBuildBadge: 'Special Build',
    specialBuildSelfPrompt: '5–8P Special Building Phase: You may build Roads, Settlements, Cities, or buy Dev Cards now, then pass.',
    specialBuildOtherPrompt: (p) => `${p} is taking their Special Building Phase…`,
    endSpecialBuildBtn: 'Done Building',
    advancedOptions: 'Advanced',
    lanTooltip: 'LAN Wi-Fi Addresses',
    compactLang: 'EN',
    tarotMyHandTab: 'My Cards',
    tarotGalleryTab: 'Card Gallery',
    harborUnlockedCharters: 'Unlocked Port Charters',
    harborOwnedBadge: 'Harbor Unlocked',
    harborLockedHint: 'Build a settlement on either adjacent coastal vertex to unlock this harbor.',
    harborInlandRate: '4:1 Inland Caravan',
    harborTradeNowBtn: 'Trade at Harbor',
    monopolyDecreeTitle: 'Iron Bank Monopoly Enacted',
    blockedPlacement: {
      distance_rule: 'Cannot build: too close to an existing settlement (Distance Rule)',
      no_road: 'Cannot build: connect one of your roads here first',
      occupied: 'Cannot build: intersection already occupied',
    },
    numberDisplayToggleTooltip: 'Rim Plaques / Pure Diorama (N)',
    playModeEyebrow: 'PLAY MODE',
    hexInspectorEyebrow: 'HEX INSPECTOR',
    rollDiceShort: 'Roll',
  },
  ja: {
    playersCountUnit: (n) => `${n}人対戦`,
    aiCountUnit: (n) => `AI ${n}名`,
    mapScaleLabel: 'マップ規模',
    mapScales: {
      standard_19: { label: '標準ウェスタロス島', badge: '3〜4人推奨', hexCountLabel: '19タイル・9港' },
      extended_30: { label: '拡張ウェスタロス', badge: '5〜6人推奨', hexCountLabel: '30タイル・11港' },
      grand_37: { label: '大ウェスタロス＆エッソス', badge: '7〜8人推奨', hexCountLabel: '37タイル・12港' },
    },
    specialBuildBadge: '特別建設フェイズ',
    specialBuildSelfPrompt: '5〜8人戦・特別建設フェイズ：街道・開拓地・都市の建設または発展カード購入が可能です。終了ボタンで次へ進みます。',
    specialBuildOtherPrompt: (p) => `${p} が特別建設フェイズを実行中…`,
    endSpecialBuildBtn: '特別建設を終了',
    advancedOptions: '詳細設定',
    lanTooltip: 'LAN 接続アドレス',
    compactLang: '日',
    tarotMyHandTab: '手札カード',
    tarotGalleryTab: 'カード図鑑',
    harborUnlockedCharters: '解放済みの港湾特権',
    harborOwnedBadge: 'この港を掌握中',
    harborLockedHint: '隣接する沿岸の頂点に開拓地を建設すると、この港の交易率が解放されます。',
    harborInlandRate: '4:1 内陸キャラバン',
    harborTradeNowBtn: 'この港で交易する',
    monopolyDecreeTitle: '鉄の銀行・独占令発動',
    blockedPlacement: {
      distance_rule: '建設不可：既存の拠点に隣接しています（距離ルール）',
      no_road: '建設不可：先に自分の街道をここまで繋いでください',
      occupied: '建設不可：この交差点はすでに占有されています',
    },
    numberDisplayToggleTooltip: '縁プレート / 純粋ジオラマ (N)',
    playModeEyebrow: 'プレイモード',
    hexInspectorEyebrow: 'ヘックス詳細',
    rollDiceShort: '振る',
  },
  ko: {
    playersCountUnit: (n) => `${n}인 대전`,
    aiCountUnit: (n) => `AI ${n}명`,
    mapScaleLabel: '대륙 맵 규모',
    mapScales: {
      standard_19: { label: '표준 웨스테로스 섬', badge: '3~4인 추천', hexCountLabel: '19타일 · 9항구' },
      extended_30: { label: '확장 웨스테로스', badge: '5~6인 추천', hexCountLabel: '30타일 · 11항구' },
      grand_37: { label: '대 웨스테로스 & 에소스', badge: '7~8인 추천', hexCountLabel: '37타일 · 12항구' },
    },
    specialBuildBadge: '특별 건설 단계',
    specialBuildSelfPrompt: '5~8인 특별 건설 단계: 도로·마을·도시 건설 또는 발전 카드 구매가 가능합니다. 완료 후 종료를 누르세요.',
    specialBuildOtherPrompt: (p) => `${p} 가문이 특별 건설 단계를 진행 중…`,
    endSpecialBuildBtn: '특별 건설 종료',
    advancedOptions: '고급 설정',
    lanTooltip: 'LAN Wi-Fi 주소',
    compactLang: '한',
    tarotMyHandTab: '보유 카드',
    tarotGalleryTab: '카드 도감',
    harborUnlockedCharters: '해금된 항구 특권',
    harborOwnedBadge: '항구 장악 중',
    harborLockedHint: '인접한 해안 교차점에 마을을 건설하면 이 항구의 교역 비율이 해금됩니다.',
    harborInlandRate: '4:1 내륙 상단',
    harborTradeNowBtn: '항구에서 교역하기',
    monopolyDecreeTitle: '강철 은행 독점령 선포',
    blockedPlacement: {
      distance_rule: '건설 불가: 인접 교차로에 이미 정착지가 있습니다 (거리 규칙)',
      no_road: '건설 불가: 먼저 자신의 도로를 이곳까지 연결하세요',
      occupied: '건설 불가: 이미 건물이 있는 교차로입니다',
    },
    numberDisplayToggleTooltip: '테두리 명판 / 순수 디오라마 (N)',
    playModeEyebrow: '플레이 모드',
    hexInspectorEyebrow: '영토 상세 정보',
    rollDiceShort: '굴리기',
  },
};

export function getExpansionStrings(locale: Locale): ExpansionUiStrings {
  return EXPANSION_STRINGS[locale] ?? EXPANSION_STRINGS['zh-TW'];
}

export function recommendedMapPreset(playerCount: number): MapScaleId {
  if (playerCount >= 7) return 'grand_37';
  if (playerCount >= 5) return 'extended_30';
  return 'standard_19';
}

const FALLBACK_HOUSES: Record<
  'martell' | 'arryn',
  Record<Locale, HouseTranslation>
> = {
  martell: {
    'zh-TW': {
      name: '馬泰爾家族',
      shortName: '馬泰爾',
      seat: '陽戟城',
      seatAndHouse: '陽戟城 · 馬泰爾家族',
      sigil: '金槍貫日',
      words: '不屈不撓',
      aiLordName: '奧柏倫·馬泰爾',
      aiLordTitle: '多恩紅毒蛇 · 陽戟城親王',
      roadName: '多恩赤陶烈日馳道',
      roadDesc: '鑲嵌金日紋章的赤陶砂岩馳道與綠洲棕櫚柱。',
      settlementName: '流水花園彩陶莊園',
      settlementDesc: '圓頂釉面赤陶亭閣與清澈碧藍水池。',
      cityName: '陽戟城金槍巨塔王宮',
      cityDesc: '高聳入雲的黃金長槍主塔與多恩陽光圓頂王宮群。',
    } as HouseTranslation,
    'zh-CN': {
      name: '马泰尔家族',
      shortName: '马泰尔',
      seat: '阳戟城',
      seatAndHouse: '阳戟城 · 马泰尔家族',
      sigil: '金枪贯日',
      words: '不屈不挠',
      aiLordName: '奥柏伦·马泰尔',
      aiLordTitle: '多恩红毒蛇 · 阳戟城亲王',
      roadName: '多恩赤陶烈日驰道',
      roadDesc: '镶嵌金日纹章的赤陶砂岩驰道。',
      settlementName: '流水花园彩陶庄园',
      settlementDesc: '圆顶釉面赤陶亭阁与碧蓝水池。',
      cityName: '阳戟城金枪巨塔王宫',
      cityDesc: '高耸入云的黄金长枪主塔与多恩圆顶王宫。',
    },
    en: {
      name: 'House Martell',
      shortName: 'Martell',
      seat: 'Sunspear',
      seatAndHouse: 'Sunspear · House Martell',
      sigil: 'Sun & Golden Spear',
      words: 'Unbowed, Unbent, Unbroken',
      aiLordName: 'Oberyn Martell',
      aiLordTitle: 'The Red Viper of Dorne',
      roadName: 'Dornish Sunstone Causeway',
      roadDesc: 'Sun-baked terracotta road inlaid with golden sun medallions.',
      settlementName: 'Water Gardens Pavilion',
      settlementDesc: 'Glazed Dornish dome manor beside turquoise pools.',
      cityName: 'Sunspear Spear-Tower Palace',
      cityDesc: 'Soaring gilded Spear Tower and terracotta Dornish domes.',
    },
    ja: {
      name: 'マーテル家',
      shortName: 'マーテル',
      seat: 'サンスピア',
      seatAndHouse: 'サンスピア・マーテル家',
      sigil: '金の槍に貫かれた太陽',
      words: '折れず、曲がらず、砕けず',
      aiLordName: 'オベリン・マーテル',
      aiLordTitle: 'ドーンの赤い毒蛇',
      roadName: 'ドーンの太陽石街道',
      roadDesc: '太陽紋の金装飾を施したテラコッタ街道。',
      settlementName: 'ウォーター・ガーデンの館',
      settlementDesc: '釉薬テラコッタのドーム館と泉の庭園。',
      cityName: 'サンスピア槍の塔宮殿',
      cityDesc: '黄金の槍の塔がそびえるドーンの王宮。',
    },
    ko: {
      name: '마르텔 가문',
      shortName: '마르텔',
      seat: '선스피어',
      seatAndHouse: '선스피어 · 마르텔 가문',
      sigil: '황금 창에 꿰뚫린 태양',
      words: '굽히지 않고, 꺾이지 않고, 부서지지 않는다',
      aiLordName: '오베린 마르텔',
      aiLordTitle: '도른의 붉은 독사',
      roadName: '도른 태양석 가도',
      roadDesc: '태양 문양이 새겨진 테라코타 사암 도로.',
      settlementName: '물의 정원 파빌리온',
      settlementDesc: '유약 테라코타 돔 저택과 에메랄드 연못.',
      cityName: '선스피어 창탑 왕궁',
      cityDesc: '황금 창탑이 솟은 도른의 웅장한 궁전.',
    },
  },
  arryn: {
    'zh-TW': {
      name: '艾林家族',
      shortName: '艾林',
      seat: '鷹巢城',
      seatAndHouse: '鷹巢城 · 艾林家族',
      sigil: '新月獵鷹',
      words: '高如榮耀',
      aiLordName: '瓊恩·艾林',
      aiLordTitle: '東境守護 · 鷹巢城公爵',
      roadName: '谷地雲石天橋棧道',
      roadDesc: '潔白雲石拱橋與青金石新月路標。',
      settlementName: '月門山麓石塔莊園',
      settlementDesc: '白石尖頂塔樓與天藍獵鷹旌旗。',
      cityName: '鷹巢城七白塔天宮',
      cityDesc: '凌駕雲端之上的七座修長純白大理石高塔與月門廊橋。',
    },
    'zh-CN': {
      name: '艾林家族',
      shortName: '艾林',
      seat: '鹰巢城',
      seatAndHouse: '鹰巢城 · 艾林家族',
      sigil: '新月猎鹰',
      words: '高如荣耀',
      aiLordName: '琼恩·艾林',
      aiLordTitle: '东境守护 · 鹰巢城公爵',
      roadName: '谷地云石天桥栈道',
      roadDesc: '洁白云石拱桥与青金石新月路标。',
      settlementName: '月门山麓石塔庄园',
      settlementDesc: '白石尖顶塔楼与天蓝猎鹰旌旗。',
      cityName: '鹰巢城七白塔天宫',
      cityDesc: '凌驾云端之上的七座修长纯白大理石高塔。',
    },
    en: {
      name: 'House Arryn',
      shortName: 'Arryn',
      seat: 'The Eyrie',
      seatAndHouse: 'The Eyrie · House Arryn',
      sigil: 'Moon & Falcon',
      words: 'As High as Honor',
      aiLordName: 'Lord Jon Arryn',
      aiLordTitle: 'Defender of the Vale & Warden of the East',
      roadName: 'Vale Marble Sky-Viaduct',
      roadDesc: 'Arched white marble mountain viaduct trimmed in lapis.',
      settlementName: 'Gates of the Moon Keep',
      settlementDesc: 'Slender white marble watchtower with sapphire roof.',
      cityName: 'The Eyrie Seven White Towers',
      cityDesc: 'Seven soaring white-marble sky towers crowned in lapis domes.',
    },
    ja: {
      name: 'アリン家',
      shortName: 'アリン',
      seat: '高巣城（アイリー）',
      seatAndHouse: '高巣城・アリン家',
      sigil: '月と隼',
      words: '誉れのごとく高く',
      aiLordName: 'ジョン・アリン公',
      aiLordTitle: '東部の守護者・アリンの谷間の領主',
      roadName: '谷間の白大理石高架道',
      roadDesc: '白大理石のアーチ橋と瑠璃色の月紋標柱。',
      settlementName: '月の門の白石館',
      settlementDesc: '瑠璃色の尖塔屋根を持つ白石の砦館。',
      cityName: '高巣城（アイリー）の七白塔',
      cityDesc: '雲上にそびえる純白大理石の七連尖塔宮殿。',
    },
    ko: {
      name: '아린 가문',
      shortName: '아린',
      seat: '이어리',
      seatAndHouse: '이어리 · 아린 가문',
      sigil: '초승달과 매',
      words: '명예만큼 드높게',
      aiLordName: '존 아린 공',
      aiLordTitle: '동부의 수호자 · 아린 계곡의 영주',
      roadName: '아린 계곡 백대리석 구름다리',
      roadDesc: '순백 대리석 아치교와 청금석 초승달 표석.',
      settlementName: '달의 문 백석 장원',
      settlementDesc: '푸른 지붕과 하얀 대리석 첨탑의 요새.',
      cityName: '이어리 일곱 백탑 천궁',
      cityDesc: '구름 위에 솟은 일곱 개의 순백 대리석 탑 궁전.',
    },
  },
};

export function getHouseTranslation(
  t: TranslationBundle,
  house: AnyHouseId
): HouseTranslation {
  const map = t.houses as Record<string, HouseTranslation | undefined>;
  if (map[house]) return map[house]!;
  if (house === 'martell' || house === 'arryn') {
    return FALLBACK_HOUSES[house][t.locale] ?? FALLBACK_HOUSES[house]['zh-TW'];
  }
  return t.houses.stark;
}

export function getSceneTranslation(
  t: TranslationBundle,
  sceneId: string
): SceneTranslation {
  const map = t.inspector.scenes as Record<string, SceneTranslation | undefined>;
  if (map[sceneId]) return map[sceneId]!;
  const pretty = sceneId
    .split('_')
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
  return {
    title: pretty,
    subtitle: 'Westeros & Essos Realm Diorama',
    region: 'The Known World',
    resourceLabel: '',
    narrative: pretty,
    landmarks: [pretty, 'Hand-crafted 3D Miniature', 'Westeros Landmark'],
  };
}
