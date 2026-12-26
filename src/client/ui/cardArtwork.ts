import type {
  DevCardInstance,
  DevCardType,
  Locale,
  ResourceType,
  VpCardId,
} from '../../shared/types';

// 15 Non-Repeating Westeros Resource Card Watercolors (3 distinct regions per resource)
import resLumber1 from '../assets/cards/res_lumber_1.jpg';
import resLumber2 from '../assets/cards/res_lumber_2.jpg';
import resLumber3 from '../assets/cards/res_lumber_3.jpg';

import resBrick1 from '../assets/cards/res_brick_1.jpg';
import resBrick2 from '../assets/cards/res_brick_2.jpg';
import resBrick3 from '../assets/cards/res_brick_3.jpg';

import resWool1 from '../assets/cards/res_wool_1.jpg';
import resWool2 from '../assets/cards/res_wool_2.jpg';
import resWool3 from '../assets/cards/res_wool_3.jpg';

import resGrain1 from '../assets/cards/res_grain_1.jpg';
import resGrain2 from '../assets/cards/res_grain_2.jpg';
import resGrain3 from '../assets/cards/res_grain_3.jpg';

import resOre1 from '../assets/cards/res_ore_1.jpg';
import resOre2 from '../assets/cards/res_ore_2.jpg';
import resOre3 from '../assets/cards/res_ore_3.jpg';

// 15 Non-Repeating Westeros Development Card Watercolors
import devKnight1 from '../assets/cards/dev_knight_1.jpg';
import devKnight2 from '../assets/cards/dev_knight_2.jpg';
import devKnight3 from '../assets/cards/dev_knight_3.jpg';
import devKnight4 from '../assets/cards/dev_knight_4.jpg';

import devVp1 from '../assets/cards/dev_vp_1.jpg';
import devVp2 from '../assets/cards/dev_vp_2.jpg';
import devVp3 from '../assets/cards/dev_vp_3.jpg';
import devVp4 from '../assets/cards/dev_vp_4.jpg';
import devVp5 from '../assets/cards/dev_vp_5.jpg';

import devRoad1 from '../assets/cards/dev_road_1.jpg';
import devRoad2 from '../assets/cards/dev_road_2.jpg';

import devMonopoly1 from '../assets/cards/dev_monopoly_1.jpg';
import devMonopoly2 from '../assets/cards/dev_monopoly_2.jpg';

import devPlenty1 from '../assets/cards/dev_plenty_1.jpg';
import devPlenty2 from '../assets/cards/dev_plenty_2.jpg';

export type LocalizedLabel = Record<Locale, string>;

export interface CardArtVariant {
  id: string;
  src: string;
  title: LocalizedLabel;
  /** Compact regional label for miniature 90px bottom hand cards (zero ellipsis clipping!) */
  shortTitle?: LocalizedLabel;
}

/** 15 Non-Repeating Westeros Resource Cards (3 iconic regional paintings per resource) */
export const RESOURCE_CARD_VARIANTS: Record<
  ResourceType,
  readonly [CardArtVariant, CardArtVariant, CardArtVariant]
> = {
  lumber: [
    {
      id: 'res_lumber_1',
      src: resLumber1,
      title: {
        'zh-TW': '狼林神木原木',
        'zh-CN': '狼林神木原木',
        en: 'Wolfswood Weirwood Timber',
        ja: '狼林のウィアウッド原木',
        ko: '늑대숲 위어우드 원목',
      },
      shortTitle: {
        'zh-TW': '狼林神木',
        'zh-CN': '狼林神木',
        en: 'Wolfswood',
        ja: '狼林の巨木',
        ko: '늑대숲',
      },
    },
    {
      id: 'res_lumber_2',
      src: resLumber2,
      title: {
        'zh-TW': '御林秋橡',
        'zh-CN': '御林秋橡',
        en: 'Kingswood Royal Oaks',
        ja: 'キングズウッドの秋楢',
        ko: '왕의 숲 가을 참나무',
      },
      shortTitle: {
        'zh-TW': '御林秋橡',
        'zh-CN': '御林秋橡',
        en: 'Kingswood',
        ja: '御林の秋楢',
        ko: '왕의 숲',
      },
    },
    {
      id: 'res_lumber_3',
      src: resLumber3,
      title: {
        'zh-TW': '鬼影雪杉',
        'zh-CN': '鬼影雪杉',
        en: 'Haunted Forest Snow-Firs',
        ja: '幽霊の森の雪杉',
        ko: '유령숲 눈전나무',
      },
      shortTitle: {
        'zh-TW': '鬼影雪杉',
        'zh-CN': '鬼影雪杉',
        en: 'Haunted Wood',
        ja: '幽霊の森',
        ko: '유령숲',
      },
    },
  ],
  brick: [
    {
      id: 'res_brick_1',
      src: resBrick1,
      title: {
        'zh-TW': '紅堡窯磚',
        'zh-CN': '红堡窑砖',
        en: 'Red Keep Crimson Kilns',
        ja: 'レッドキープの紅窯煉瓦',
        ko: '레드 킵 붉은 가마 벽돌',
      },
      shortTitle: {
        'zh-TW': '紅堡窯磚',
        'zh-CN': '红堡窑砖',
        en: 'Red Keep',
        ja: '紅堡の窯磚',
        ko: '레드 킵',
      },
    },
    {
      id: 'res_brick_2',
      src: resBrick2,
      title: {
        'zh-TW': '多恩紅砂岩',
        'zh-CN': '多恩红砂岩',
        en: 'Dorne Sun-Baked Terracotta',
        ja: 'ドーンの赤砂岩',
        ko: '도른 붉은 테라코타',
      },
      shortTitle: {
        'zh-TW': '多恩紅岩',
        'zh-CN': '多恩红岩',
        en: 'Dorne Clay',
        ja: 'ドーン赤岩',
        ko: '도른 점토',
      },
    },
    {
      id: 'res_brick_3',
      src: resBrick3,
      title: {
        'zh-TW': '奔流城紅石砌',
        'zh-CN': '奔流城红石砌',
        en: 'Riverrun Red Riverstone',
        ja: 'リヴァーランの紅川石',
        ko: '리버런 붉은 강돌',
      },
      shortTitle: {
        'zh-TW': '奔流城石',
        'zh-CN': '奔流城石',
        en: 'Riverrun',
        ja: '奔流城石',
        ko: '리버런',
      },
    },
  ],
  wool: [
    {
      id: 'res_wool_1',
      src: resWool1,
      title: {
        'zh-TW': '高庭玫瑰牧場',
        'zh-CN': '高庭玫瑰牧场',
        en: 'Highgarden Rose-Maze Flock',
        ja: 'ハイガーデン薔薇迷宮の羊群',
        ko: '하이가든 장미 미로 양 떼',
      },
      shortTitle: {
        'zh-TW': '高庭牧場',
        'zh-CN': '高庭牧场',
        en: 'Highgarden',
        ja: '高庭の牧羊',
        ko: '하이가든',
      },
    },
    {
      id: 'res_wool_2',
      src: resWool2,
      title: {
        'zh-TW': '艾林谷高地羊',
        'zh-CN': '艾林谷高地羊',
        en: 'Vale Highland Flock',
        ja: 'アリンの谷の高地羊',
        ko: '베일 고원 양 떼',
      },
      shortTitle: {
        'zh-TW': '艾林高地',
        'zh-CN': '艾林高地',
        en: 'Vale Flock',
        ja: '艾林の高地',
        ko: '베일 고원',
      },
    },
    {
      id: 'res_wool_3',
      src: resWool3,
      title: {
        'zh-TW': '熊島紫石南羊',
        'zh-CN': '熊岛紫石南羊',
        en: 'Bear Island Moor Ram',
        ja: '熊の島のヒース羊',
        ko: '곰섬 황야 숫양',
      },
      shortTitle: {
        'zh-TW': '熊島荒原',
        'zh-CN': '熊岛荒原',
        en: 'Bear Island',
        ja: '熊の島',
        ko: '곰섬 양',
      },
    },
  ],
  grain: [
    {
      id: 'res_grain_1',
      src: resGrain1,
      title: {
        'zh-TW': '河灣地金麥磨坊',
        'zh-CN': '河湾地金麦磨坊',
        en: 'Reach Goldengrove Windmill',
        ja: 'リーチ黄金林の麦風車',
        ko: '리치 골든그로브 풍차',
      },
      shortTitle: {
        'zh-TW': '河灣磨坊',
        'zh-CN': '河湾磨坊',
        en: 'Goldengrove',
        ja: '黄金林磨坊',
        ko: '골든그로브',
      },
    },
    {
      id: 'res_grain_2',
      src: resGrain2,
      title: {
        'zh-TW': '青亭島梯田大麥',
        'zh-CN': '青亭岛梯田大麦',
        en: 'Arbor Terraced Barley',
        ja: 'アーバーの段々大麦',
        ko: '아버 계단식 보리',
      },
      shortTitle: {
        'zh-TW': '青亭梯田',
        'zh-CN': '青亭梯田',
        en: 'Arbor Fields',
        ja: '青亭の大麦',
        ko: '아버 보리',
      },
    },
    {
      id: 'res_grain_3',
      src: resGrain3,
      title: {
        'zh-TW': '黑水河糧倉',
        'zh-CN': '黑水河粮仓',
        en: 'Blackwater Royal Granary',
        ja: 'ブラックウォーター王室穀倉',
        ko: '블랙워터 왕실 곡창',
      },
      shortTitle: {
        'zh-TW': '黑水糧倉',
        'zh-CN': '黑水粮仓',
        en: 'Blackwater',
        ja: '黒水穀倉',
        ko: '블랙워터',
      },
    },
  ],
  ore: [
    {
      id: 'res_ore_1',
      src: resOre1,
      title: {
        'zh-TW': '鐵群島派克城鐵礦',
        'zh-CN': '铁群岛派克城铁矿',
        en: 'Pyke Sea-Bridge Iron Ore',
        ja: 'パイク城海橋の鉄鉱石',
        ko: '파이크 해안교 철광석',
      },
      shortTitle: {
        'zh-TW': '派克鐵礦',
        'zh-CN': '派克铁矿',
        en: 'Pyke Ore',
        ja: 'パイク鉄鉱',
        ko: '파이크 철광',
      },
    },
    {
      id: 'res_ore_2',
      src: resOre2,
      title: {
        'zh-TW': '龍石島龍晶',
        'zh-CN': '龙石岛龙晶',
        en: 'Dragonstone Dragonglass',
        ja: 'ドラゴンストーンの黒曜石',
        ko: '드래곤스톤 드래곤글라스',
      },
      shortTitle: {
        'zh-TW': '龍石龍晶',
        'zh-CN': '龙石龙晶',
        en: 'Dragonstone',
        ja: '龍石島龍晶',
        ko: '드래곤스톤',
      },
    },
    {
      id: 'res_ore_3',
      src: resOre3,
      title: {
        'zh-TW': '凱岩城金脈礦',
        'zh-CN': '凯岩城金脉矿',
        en: 'Casterly Rock Gold-Vein',
        ja: 'キャスタリーロック金脈',
        ko: '캐스털리 록 금맥',
      },
      shortTitle: {
        'zh-TW': '凱岩金脈',
        'zh-CN': '凯岩金脉',
        en: 'Casterly Rock',
        ja: '凱岩城金脈',
        ko: '캐스털리 록',
      },
    },
  ],
};

/** 15 Non-Repeating Westeros Development Cards (4 Knight Orders, 5 VP Landmarks, 2 Roads, 2 Monopolies, 2 Plenties) */
export const DEV_CARD_VARIANTS: Record<DevCardType, readonly CardArtVariant[]> =
  {
    knight: [
      {
        id: 'dev_knight_1',
        src: devKnight1,
        title: {
          'zh-TW': '御林鐵衛白騎士',
          'zh-CN': '御林铁卫白骑士',
          en: 'Kingsguard White Cloak',
          ja: '王の盾の白騎士',
          ko: '킹스가드 백색 망토',
        },
      },
      {
        id: 'dev_knight_2',
        src: devKnight2,
        title: {
          'zh-TW': '北境冰原狼騎兵',
          'zh-CN': '北境冰原狼骑兵',
          en: 'Winterfell Wolf-Rider',
          ja: 'ウィンターフェル狼騎兵',
          ko: '윈터펠 늑대 기수',
        },
      },
      {
        id: 'dev_knight_3',
        src: devKnight3,
        title: {
          'zh-TW': '多恩太陽長矛手',
          'zh-CN': '多恩太阳长矛手',
          en: 'Dornish Sun-Spear Lancer',
          ja: 'ドーンの太陽槍騎兵',
          ko: '도른 태양창 기병',
        },
      },
      {
        id: 'dev_knight_4',
        src: devKnight4,
        title: {
          'zh-TW': '守夜人長城遊騎兵',
          'zh-CN': '守夜人长城游骑兵',
          en: "Night's Watch Ranger",
          ja: '冥夜の守人レンジャー',
          ko: '나이트 워치 정찰대',
        },
      },
    ],
    victory_point: [
      {
        id: 'dev_vp_1',
        src: devVp1,
        title: {
          'zh-TW': '風息堡海崖要塞',
          'zh-CN': '风息堡海崖要塞',
          en: "Storm's End Bastion",
          ja: 'ストームズエンド要塞',
          ko: '스톰즈 엔드 해안 요새',
        },
      },
      {
        id: 'dev_vp_2',
        src: devVp2,
        title: {
          'zh-TW': '貝勒大聖堂',
          'zh-CN': '贝勒大圣堂',
          en: 'Great Sept of Baelor',
          ja: 'ベイラー大聖堂',
          ko: '베일러 대성당',
        },
      },
      {
        id: 'dev_vp_3',
        src: devVp3,
        title: {
          'zh-TW': '舊鎮學城燈塔',
          'zh-CN': '旧镇学城灯塔',
          en: 'Citadel & Hightower',
          ja: 'オールドタウン学城灯台',
          ko: '시타델과 하이타워',
        },
      },
      {
        id: 'dev_vp_4',
        src: devVp4,
        title: {
          'zh-TW': '紅堡鐵王座廳',
          'zh-CN': '红堡铁王座厅',
          en: 'Red Keep Iron Throne',
          ja: 'レッドキープ鉄の玉座',
          ko: '레드 킵 철왕좌 홀',
        },
      },
      {
        id: 'dev_vp_5',
        src: devVp5,
        title: {
          'zh-TW': '臨冬城神木林',
          'zh-CN': '临冬城神木林',
          en: 'Winterfell Godswood',
          ja: 'ウィンターフェル神々の森',
          ko: '윈터펠 신의 숲',
        },
      },
    ],
    road_building: [
      {
        id: 'dev_road_1',
        src: devRoad1,
        title: {
          'zh-TW': '國王大道石拱橋',
          'zh-CN': '国王大道石拱桥',
          en: 'Kingsroad Stone Bridge',
          ja: '王の道の石造アーチ橋',
          ko: '왕의 길 석조 아치교',
        },
      },
      {
        id: 'dev_road_2',
        src: devRoad2,
        title: {
          'zh-TW': '玫瑰大道海崖官道',
          'zh-CN': '玫瑰大道海崖官道',
          en: 'Rose Road Cliff Highway',
          ja: 'バラの道の断崖街道',
          ko: '장미의 길 해안 가도',
        },
      },
    ],
    monopoly: [
      {
        id: 'dev_monopoly_1',
        src: devMonopoly1,
        title: {
          'zh-TW': '布拉佛斯鐵金庫',
          'zh-CN': '布拉佛斯铁金库',
          en: 'Iron Bank of Braavos',
          ja: 'ブレーヴォスの鉄の銀行',
          ko: '브라보스의 강철 은행',
        },
      },
      {
        id: 'dev_monopoly_2',
        src: devMonopoly2,
        title: {
          'zh-TW': '財政大臣金龍寶庫',
          'zh-CN': '财政大臣金龙宝库',
          en: 'Master of Coin Treasury',
          ja: '大蔵大臣の金貨宝物庫',
          ko: '재무대신의 황금 보고',
        },
      },
    ],
    year_of_plenty: [
      {
        id: 'dev_plenty_1',
        src: devPlenty1,
        title: {
          'zh-TW': '河灣地豐收盛宴',
          'zh-CN': '河湾地丰收盛宴',
          en: 'Reach Autumn Harvest',
          ja: 'リーチの秋収穫祭',
          ko: '리치 가을 대풍년',
        },
      },
      {
        id: 'dev_plenty_2',
        src: devPlenty2,
        title: {
          'zh-TW': '青亭島黃金佳釀',
          'zh-CN': '青亭岛黄金佳酿',
          en: 'Arbor Golden Vintage',
          ja: 'アーバーの黄金葡萄醸造',
          ko: '아버 황금 빈티지',
        },
      },
    ],
  };

/** 1-to-1 bijection from engine VpCardId to the 5 unique Westeros VP landmark paintings */
export const VP_RELIC_TO_VARIANT_INDEX: Record<VpCardId, number> = {
  harrenhal_tourney: 0, // Storm's End Bastion
  sept_of_baelor: 1, // Great Sept of Baelor
  citadel_library: 2, // Citadel & Hightower
  iron_throne: 3, // Red Keep Iron Throne
  valyrian_steel: 4, // Winterfell Godswood
};

/** Default representative card artwork per resource/dev type */
export const RESOURCE_CARD_ART: Record<ResourceType, string> = {
  lumber: RESOURCE_CARD_VARIANTS.lumber[0].src,
  brick: RESOURCE_CARD_VARIANTS.brick[0].src,
  wool: RESOURCE_CARD_VARIANTS.wool[0].src,
  grain: RESOURCE_CARD_VARIANTS.grain[0].src,
  ore: RESOURCE_CARD_VARIANTS.ore[0].src,
};

export const DEV_CARD_ART: Record<DevCardType, string> = {
  knight: DEV_CARD_VARIANTS.knight[0].src,
  victory_point: DEV_CARD_VARIANTS.victory_point[0].src,
  road_building: DEV_CARD_VARIANTS.road_building[0].src,
  monopoly: DEV_CARD_VARIANTS.monopoly[0].src,
  year_of_plenty: DEV_CARD_VARIANTS.year_of_plenty[0].src,
};

function stableHash(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/**
 * Deterministically assigns a DISTINCT watercolor variant index to every Development Card
 * instance in a player's hand so identical card types NEVER repeat their painting in hand!
 * - 5 VP cards -> indices 0..4 (respecting vpCardId bijection first)
 * - 2 Road / 2 Monopoly / 2 Plenty -> indices 0, 1
 * - Up to 4 Knights -> indices 0..3
 */
export function assignDevCardVariantIndices(
  cards: readonly DevCardInstance[]
): Map<string, number> {
  const result = new Map<string, number>();
  const byType = new Map<DevCardType, DevCardInstance[]>();

  for (const card of cards) {
    const bucket = byType.get(card.type) ?? [];
    bucket.push(card);
    byType.set(card.type, bucket);
  }

  for (const [type, group] of byType.entries()) {
    const variants = DEV_CARD_VARIANTS[type];
    const sorted = [...group].sort((a, b) => a.id.localeCompare(b.id));

    if (type === 'victory_point') {
      const used = new Set<number>();
      for (const card of sorted) {
        let idx =
          card.vpCardId !== undefined
            ? VP_RELIC_TO_VARIANT_INDEX[card.vpCardId]
            : stableHash(card.id) % variants.length;
        if (used.has(idx)) {
          for (let offset = 1; offset < variants.length; offset++) {
            const candidate = (idx + offset) % variants.length;
            if (!used.has(candidate)) {
              idx = candidate;
              break;
            }
          }
        }
        used.add(idx);
        result.set(card.id, idx);
      }
    } else {
      const baseOffset =
        sorted.length > 0 ? stableHash(sorted[0].id) % variants.length : 0;
      sorted.forEach((card, rank) => {
        result.set(card.id, (baseOffset + rank) % variants.length);
      });
    }
  }

  return result;
}

export function getDevCardVariant(
  type: DevCardType,
  variantIndex = 0,
  vpCardId?: VpCardId
): CardArtVariant {
  const variants = DEV_CARD_VARIANTS[type];
  if (type === 'victory_point' && vpCardId !== undefined && variantIndex < 0) {
    return variants[VP_RELIC_TO_VARIANT_INDEX[vpCardId] ?? 0];
  }
  const safeIdx = ((variantIndex % variants.length) + variants.length) % variants.length;
  return variants[safeIdx];
}

export function getLocalizedCardTitle(
  variant: CardArtVariant,
  locale: Locale
): string {
  return variant.title[locale] ?? variant.title.en;
}

export function getLocalizedCardShortTitle(
  variant: CardArtVariant,
  locale: Locale
): string {
  return (
    variant.shortTitle?.[locale] ??
    variant.shortTitle?.en ??
    variant.title[locale] ??
    variant.title.en
  );
}
