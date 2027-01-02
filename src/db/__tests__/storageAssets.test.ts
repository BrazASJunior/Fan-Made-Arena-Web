import { describe, expect, it } from 'vitest';
import {
  EMPTY_ICON_PATH,
  buildDynamicAssetGallery,
  buildHeroFolderAssetGallery,
  canonicalAssetSlug,
  extractSupabaseStoragePath,
  findIconReferencesInDatabase,
  formatStorageBytes,
  getAssetFolderKey,
  isSupabaseStorageUrl,
  remapIconUrlInDatabase,
  resolveAssetUrl,
  stripAssetFragment,
  summarizeCloudStorageUsage,
  type AssetGalleryGroups,
} from '../../utils/assets';
import {
  DEFAULT_ICON_TRANSFORM,
  applyIconTransformToUrl,
  describeIconTransform,
  getIconTransformStyle,
  hasIconTransform,
  parseIconTransform,
} from '../../utils/iconTransform';
import { crc32, createStoreZip } from '../../utils/zip';
import type { GameDatabase } from '../../types/game';

function emptyGallery(): AssetGalleryGroups {
  return { characters: [], skills: [], elements: [], universes: [] };
}

function makeBaseStats() {
  return {
    maximumLife: 100,
    currentLife: 100,
    minimumLife: 0,
    speed: 100,
    forces: {},
    powers: {},
    potentials: {},
    resistances: {},
    vulnerabilities: {},
  };
}

function makeMinimalDb(): GameDatabase {
  return {
    version: 1,
    universes: [{ id: 'u1', name: 'Pokemon', icon: './assets/images/universes/pokemon.png', description: '' }],
    heroes: [
      {
        id: 'h_bulba',
        name: 'Bulbasaur',
        universeId: 'u1',
        icon: 'https://demo.supabase.co/storage/v1/object/public/fma-assets/characters/bulbasaur.webp',
        description: '',
        stats: makeBaseStats(),
        traitId: 'tr_overgrow',
        qSkillId: 'sk_vine',
        wSkillId: 'sk_shared',
        eSkillId: '',
        rSkillId: '',
        progression: [
          {
            id: 'p1',
            star: 2,
            name: 'Ivysaur',
            icon: 'https://demo.supabase.co/storage/v1/object/public/fma-assets/characters/ivysaur.webp#fx=z:1.2',
            talentIds: [],
          },
        ],
      },
      {
        id: 'h_char',
        name: 'Charmander',
        universeId: 'u1',
        icon: 'https://demo.supabase.co/storage/v1/object/public/fma-assets/characters/charmander.webp',
        description: '',
        stats: makeBaseStats(),
        traitId: '',
        qSkillId: 'sk_flamethrower',
        wSkillId: 'sk_shared',
        eSkillId: '',
        rSkillId: '',
      },
    ],
    traits: [
      {
        id: 'tr_overgrow',
        name: 'Overgrow',
        icon: 'https://demo.supabase.co/storage/v1/object/public/fma-assets/skills/overgrow.webp',
        description: '',
        actions: [],
      },
    ],
    skills: [
      {
        id: 'sk_vine',
        name: 'Vine Whip',
        icon: 'https://demo.supabase.co/storage/v1/object/public/fma-assets/skills/vine-whip.webp',
        description: '',
        decisionBounds: 0,
        actions: [
          {
            id: 'a_vine',
            name: 'Vine Strike',
            icon: 'https://demo.supabase.co/storage/v1/object/public/fma-assets/skills/vine-strike.webp',
            priority: 100,
            castTime: 100,
            chance: 100,
            target: 'SelectAim',
            effects: [
              {
                id: 'e_vine',
                type: 'Buff',
                operation: 'Apply',
                entityId: 'buf_vine',
                value: 1,
                target: 'SelectAim',
              },
            ],
          },
        ],
      },
      {
        id: 'sk_flamethrower',
        name: 'Flamethrower',
        icon: 'https://demo.supabase.co/storage/v1/object/public/fma-assets/skills/flamethrower.webp',
        description: '',
        decisionBounds: 0,
        actions: [],
      },
      {
        id: 'sk_shared',
        name: 'Tackle',
        icon: 'https://demo.supabase.co/storage/v1/object/public/fma-assets/skills/tackle.webp',
        description: '',
        decisionBounds: 0,
        actions: [],
      },
    ],
    buffs: [
      {
        id: 'buf_vine',
        name: 'Vine Root',
        category: 'Buff',
        icon: 'https://demo.supabase.co/storage/v1/object/public/fma-assets/elements/vine-root.webp',
        description: '',
        duration: 2,
        permanent: false,
        stackable: false,
        effects: [],
      },
      {
        id: 'buf_orphan',
        name: 'Mystery Buff',
        category: 'Buff',
        icon: 'https://demo.supabase.co/storage/v1/object/public/fma-assets/elements/mystery-buff.webp',
        description: '',
        duration: 2,
        permanent: false,
        stackable: false,
        effects: [],
      },
    ],
    barriers: [],
    items: [],
    fields: [],
    minions: [
      {
        id: 'min_bulb',
        name: 'Bulb',
        icon: 'https://demo.supabase.co/storage/v1/object/public/fma-assets/elements/bulb.webp',
        description: '',
        stats: makeBaseStats(),
        innateBuffIds: ['buf_orphan_linked'],
        action: {
          id: 'a_synth',
          name: 'Synthesis',
          icon: 'https://demo.supabase.co/storage/v1/object/public/fma-assets/skills/synthesis.webp',
          priority: 100,
          castTime: 100,
          chance: 100,
          target: 'Self',
          effects: [],
        },
      },
    ],
    talents: [
      {
        id: 'tal_ember',
        name: 'Hotter Ember',
        icon: 'https://demo.supabase.co/storage/v1/object/public/fma-assets/skills/hotter-ember.webp',
        description: '',
        heroIds: ['h_char'],
        patches: [
          {
            kind: 'addAction',
            targetSkillId: 'sk_flamethrower',
            action: {
              id: 'a_patch',
              name: 'Afterburn',
              icon: 'https://demo.supabase.co/storage/v1/object/public/fma-assets/skills/afterburn.webp',
              priority: 100,
              castTime: 100,
              chance: 100,
              target: 'SelectAim',
              effects: [],
            },
          },
        ],
      },
    ],
  } as unknown as GameDatabase;
}

describe('ZIP Store-mode builder', () => {
  it('computes standard IEEE CRC-32 for "123456789"', () => {
    const bytes = new TextEncoder().encode('123456789');
    expect(crc32(bytes)).toBe(0xcbf43926);
  });

  it('produces valid PKZIP headers preserving folder paths and exact payloads', async () => {
    const payloadA = new Uint8Array([1, 2, 3, 4, 5]);
    const payloadB = new TextEncoder().encode('hello-arena');
    const blob = createStoreZip([
      { path: 'skills/flamethrower.webp', data: payloadA },
      { path: '/elements/vine-root.png', data: payloadB },
    ]);

    expect(blob.type).toBe('application/zip');
    const bytes = new Uint8Array(await blob.arrayBuffer());
    const view = new DataView(bytes.buffer);

    // Local file header signature #1
    expect(view.getUint32(0, true)).toBe(0x04034b50);
    const nameLen1 = view.getUint16(26, true);
    const name1 = new TextDecoder().decode(bytes.slice(30, 30 + nameLen1));
    expect(name1).toBe('skills/flamethrower.webp');
    expect(bytes.slice(30 + nameLen1, 30 + nameLen1 + payloadA.length)).toEqual(payloadA);

    // Local file header #2
    const offset2 = 30 + nameLen1 + payloadA.length;
    expect(view.getUint32(offset2, true)).toBe(0x04034b50);
    const nameLen2 = view.getUint16(offset2 + 26, true);
    const name2 = new TextDecoder().decode(bytes.slice(offset2 + 30, offset2 + 30 + nameLen2));
    expect(name2).toBe('elements/vine-root.png');
    expect(bytes.slice(offset2 + 30 + nameLen2, offset2 + 30 + nameLen2 + payloadB.length)).toEqual(payloadB);

    // Central directory signature
    const cdOffset = offset2 + 30 + nameLen2 + payloadB.length;
    expect(view.getUint32(cdOffset, true)).toBe(0x02014b50);

    // End of central directory signature (last 22 bytes)
    const eocdOffset = bytes.length - 22;
    expect(view.getUint32(eocdOffset, true)).toBe(0x06054b50);
    expect(view.getUint16(eocdOffset + 10, true)).toBe(2);
    expect(view.getUint32(eocdOffset + 16, true)).toBe(cdOffset);
  });
});

describe('Supabase Storage URL & fragment helpers', () => {
  it('extracts bucket-relative paths and strips query/fragment suffixes', () => {
    const url =
      'https://abc.supabase.co/storage/v1/object/public/fma-assets/skills/flamethrower%20fire.webp?t=123#fx=z:1.5,inv:1';
    expect(stripAssetFragment(url)).toBe(
      'https://abc.supabase.co/storage/v1/object/public/fma-assets/skills/flamethrower%20fire.webp?t=123'
    );
    expect(isSupabaseStorageUrl(url)).toBe(true);
    expect(extractSupabaseStoragePath(url)).toBe('skills/flamethrower fire.webp');
    expect(extractSupabaseStoragePath('./assets/images/skills/Flamethrower.jpeg')).toBeNull();
    expect(extractSupabaseStoragePath('https://example.com/image.png')).toBeNull();
  });

  it('normalizes slugs across naming styles and extensions', () => {
    expect(canonicalAssetSlug('./assets/images/elements/Flamethrower Fire.jpeg')).toBe(
      canonicalAssetSlug('https://abc.supabase.co/storage/v1/object/public/fma-assets/elements/flamethrower-fire.webp')
    );
  });
});

describe('Gallery deduplication & hero-nested grouping', () => {
  it('deduplicates restored local files matching cloud slugs while keeping distinct cloud extensions', () => {
    const db = makeMinimalDb();
    const localAssets: AssetGalleryGroups = {
      characters: [],
      skills: [
        { label: 'Flamethrower', path: './assets/images/skills/Flamethrower.jpeg' },
        { label: 'Only Local', path: './assets/images/skills/Only Local.png' },
      ],
      elements: [
        { label: 'Flamethrower Fire', path: './assets/images/elements/Flamethrower Fire.jpeg' },
      ],
      universes: [],
    };
    const cloudAssets: AssetGalleryGroups = {
      characters: [],
      skills: [
        {
          label: 'Flamethrower',
          path: 'https://demo.supabase.co/storage/v1/object/public/fma-assets/skills/flamethrower.webp',
          source: 'cloud',
          storagePath: 'skills/flamethrower.webp',
        },
        {
          label: 'Flamethrower',
          path: 'https://demo.supabase.co/storage/v1/object/public/fma-assets/skills/flamethrower.jpeg',
          source: 'cloud',
          storagePath: 'skills/flamethrower.jpeg',
        },
      ],
      elements: [
        {
          label: 'Flamethrower Fire',
          path: 'https://demo.supabase.co/storage/v1/object/public/fma-assets/elements/flamethrower-fire.webp',
          source: 'cloud',
          storagePath: 'elements/flamethrower-fire.webp',
        },
      ],
      universes: [],
    };

    const groups = buildDynamicAssetGallery(db, localAssets, cloudAssets);
    const skillGroup = groups.find((g) => g.title === 'Skills & Actions')!;
    const skillPaths = skillGroup.items.map((i) => i.path);

    // Restored local Flamethrower.jpeg is suppressed because cloud has flamethrower.*
    expect(skillPaths).not.toContain('./assets/images/skills/Flamethrower.jpeg');
    // Both distinct cloud files remain visible so the user can delete duplicates
    expect(skillPaths).toContain(
      'https://demo.supabase.co/storage/v1/object/public/fma-assets/skills/flamethrower.webp'
    );
    expect(skillPaths).toContain(
      'https://demo.supabase.co/storage/v1/object/public/fma-assets/skills/flamethrower.jpeg'
    );
    // Unmatched local file stays visible
    expect(skillPaths).toContain('./assets/images/skills/Only Local.png');

    const elGroup = groups.find((g) => g.title === 'Elements & Minions')!;
    expect(elGroup.items.map((i) => i.path)).not.toContain(
      './assets/images/elements/Flamethrower Fire.jpeg'
    );
  });

  it('merges portraits, skills, actions, talents, and elements into flat character-focused folders', () => {
    const db = makeMinimalDb();
    const folders = buildHeroFolderAssetGallery(db, emptyGallery(), undefined);

    expect(folders.map((f) => f.title)).toEqual([
      'Bulbasaur',
      'Charmander',
      'Shared (Multiple Heroes)',
      'Universes',
      'General / Unassigned',
    ]);

    const bulba = folders.find((f) => f.heroId === 'h_bulba')!;
    expect(bulba.kind).toBe('hero');
    expect(bulba.icon).toBe(
      'https://demo.supabase.co/storage/v1/object/public/fma-assets/characters/bulbasaur.webp'
    );
    // Character portraits appear first in the folder
    expect(bulba.items.slice(0, 2).map((i) => i.label)).toEqual(['Bulbasaur', 'Ivysaur']);
    expect(bulba.items.map((i) => i.label)).toEqual(
      expect.arrayContaining(['Bulbasaur', 'Ivysaur', 'Overgrow', 'Vine Whip', 'Vine Strike', 'Vine Root'])
    );

    const charmander = folders.find((f) => f.heroId === 'h_char')!;
    expect(charmander.items.slice(0, 1).map((i) => i.label)).toEqual(['Charmander']);
    expect(charmander.items.map((i) => i.label)).toEqual(
      expect.arrayContaining(['Charmander', 'Flamethrower', 'Hotter Ember', 'Afterburn'])
    );

    const shared = folders.find((f) => f.kind === 'shared')!;
    expect(shared.items.map((i) => i.label)).toEqual(['Tackle']);

    const universes = folders.find((f) => f.kind === 'universes')!;
    expect(universes.items.map((i) => i.label)).toEqual(['pokemon']);

    const unassigned = folders.find((f) => f.kind === 'unassigned')!;
    expect(unassigned.items.map((i) => i.label)).toEqual(
      expect.arrayContaining(['Mystery Buff', 'Bulb', 'Synthesis'])
    );
  });

  it('finds database references across hero progression, skills, actions, elements, minions, and talents', () => {
    const db = makeMinimalDb();
    expect(
      findIconReferencesInDatabase(
        db,
        'https://demo.supabase.co/storage/v1/object/public/fma-assets/characters/ivysaur.webp'
      )
    ).toEqual([
      {
        collection: 'heroes',
        id: 'h_bulba',
        name: 'Bulbasaur',
        field: 'Progression (2★ Ivysaur)',
      },
    ]);

    expect(
      findIconReferencesInDatabase(
        db,
        'https://demo.supabase.co/storage/v1/object/public/fma-assets/skills/afterburn.webp'
      )
    ).toEqual([
      {
        collection: 'talents',
        id: 'tal_ember',
        name: 'Hotter Ember',
        field: 'Patch Action: Afterburn',
      },
    ]);

    expect(
      findIconReferencesInDatabase(
        db,
        'https://demo.supabase.co/storage/v1/object/public/fma-assets/elements/vine-root.webp'
      )
    ).toEqual([
      {
        collection: 'buffs',
        id: 'buf_vine',
        name: 'Vine Root',
        field: 'Icon',
      },
    ]);

    expect(
      findIconReferencesInDatabase(
        db,
        'https://demo.supabase.co/storage/v1/object/public/fma-assets/skills/synthesis.webp'
      )
    ).toEqual([
      {
        collection: 'minions',
        id: 'min_bulb',
        name: 'Bulb',
        field: 'Action: Synthesis',
      },
    ]);
  });
});

describe('Non-destructive icon transforms (#fx=...)', () => {
  it('returns default identity transform when URL has no #fx= fragment or is malformed', () => {
    expect(parseIconTransform(undefined)).toEqual(DEFAULT_ICON_TRANSFORM);
    expect(parseIconTransform('https://demo.supabase.co/a.webp')).toEqual(DEFAULT_ICON_TRANSFORM);
    expect(parseIconTransform('https://demo.supabase.co/a.webp#section-2')).toEqual(DEFAULT_ICON_TRANSFORM);
    expect(parseIconTransform('https://demo.supabase.co/a.webp#fx=z:abc,foo:bar')).toEqual(DEFAULT_ICON_TRANSFORM);
    expect(hasIconTransform(DEFAULT_ICON_TRANSFORM)).toBe(false);
    expect(getIconTransformStyle(DEFAULT_ICON_TRANSFORM)).toEqual({});
    expect(describeIconTransform(DEFAULT_ICON_TRANSFORM)).toBe('Original (no transform)');
  });

  it('parses and clamps all transform parameters from #fx=...', () => {
    const t = parseIconTransform(
      'https://demo.supabase.co/a.webp?t=9#fx=z:9,x:-250,y:12.5,r:45,fh:1,fv:0,inv:1,hue:400,gray:120,br:25,ct:120,sat:300'
    );
    expect(t).toEqual({
      zoom: 4,
      x: -200,
      y: 12.5,
      rotate: 45,
      flipH: true,
      flipV: false,
      invert: true,
      hue: 40,
      grayscale: 100,
      brightness: 50,
      contrast: 120,
      saturate: 250,
    });
    expect(parseIconTransform('https://demo.supabase.co/a.webp#fx=x:-99,y:110').x).toBe(-99);
    expect(parseIconTransform('https://demo.supabase.co/a.webp#fx=x:-99,y:110').y).toBe(110);
    expect(hasIconTransform(t)).toBe(true);
  });

  it('serializes only non-default parameters, replaces existing #fx=, and preserves query params', () => {
    const base = 'https://demo.supabase.co/skills/fire.webp?v=2#fx=inv:1,r:90';
    expect(applyIconTransformToUrl(base, { ...DEFAULT_ICON_TRANSFORM })).toBe(
      'https://demo.supabase.co/skills/fire.webp?v=2'
    );

    const edited = applyIconTransformToUrl(base, {
      ...DEFAULT_ICON_TRANSFORM,
      zoom: 1.4,
      x: 10,
      y: -5,
      rotate: 45,
      flipH: true,
      invert: true,
      hue: 180,
    });
    expect(edited).toBe(
      'https://demo.supabase.co/skills/fire.webp?v=2#fx=z:1.4,x:10,y:-5,r:45,fh:1,inv:1,hue:180'
    );
  });

  it('uses native-resolution sizing for geometry edits and omits position:absolute for filter-only edits', () => {
    const geoStyle = getIconTransformStyle({
      ...DEFAULT_ICON_TRANSFORM,
      zoom: 1.5,
      x: 10,
      y: -5,
      rotate: 30,
      flipH: true,
      invert: true,
      hue: 180,
      grayscale: 20,
      brightness: 110,
      contrast: 120,
      saturate: 130,
    });
    expect(geoStyle.position).toBe('absolute');
    expect(geoStyle.width).toBe('150%');
    expect(geoStyle.height).toBe('150%');
    expect(geoStyle.left).toBe('calc(50% + 10%)');
    expect(geoStyle.top).toBe('calc(50% + -5%)');
    expect(geoStyle.maxWidth).toBe('none');
    expect(geoStyle.maxHeight).toBe('none');
    expect(geoStyle.transform).toBe('translate(-50%, -50%) rotate(30deg) scale(-1, 1)');
    expect(geoStyle.transformOrigin).toBe('center center');
    expect(geoStyle.filter).toBe(
      'invert(1) hue-rotate(180deg) grayscale(20%) brightness(110%) contrast(120%) saturate(130%)'
    );

    const filterOnlyStyle = getIconTransformStyle({
      ...DEFAULT_ICON_TRANSFORM,
      invert: true,
      hue: 120,
    });
    expect(filterOnlyStyle.position).toBeUndefined();
    expect(filterOnlyStyle.transform).toBeUndefined();
    expect(filterOnlyStyle.filter).toBe('invert(1) hue-rotate(120deg)');
  });

  it('strips #fx=... inside resolveAssetUrl while preserving query cache-busters and local encoding', () => {
    expect(
      resolveAssetUrl('./assets/images/skills/Flamethrower Fire.jpeg#fx=z:1.4,inv:1', '/app/')
    ).toBe('/app/assets/images/skills/Flamethrower%20Fire.jpeg');
    expect(
      resolveAssetUrl(
        'https://demo.supabase.co/storage/v1/object/public/fma-assets/skills/flamethrower.webp?v=123456#fx=z:1.4'
      )
    ).toBe(
      'https://demo.supabase.co/storage/v1/object/public/fma-assets/skills/flamethrower.webp?v=123456'
    );
  });

  it('deduplicates and matches Supabase URLs carrying ?v= cache-busters and #fx= fragments', () => {
    const db = makeMinimalDb();
    const versionedUrl =
      'https://demo.supabase.co/storage/v1/object/public/fma-assets/skills/flamethrower.webp?v=123456#fx=z:1.5';
    db.skills[1].icon = versionedUrl;

    const cleanUrl =
      'https://demo.supabase.co/storage/v1/object/public/fma-assets/skills/flamethrower.webp';
    const cloudAssets: AssetGalleryGroups = {
      characters: [],
      skills: [
        {
          label: 'Flamethrower',
          path: cleanUrl,
          source: 'cloud',
          storagePath: 'skills/flamethrower.webp',
        },
      ],
      elements: [],
      universes: [],
    };

    const groups = buildDynamicAssetGallery(db, emptyGallery(), cloudAssets);
    const skillItems = groups.find((g) => g.title === 'Skills & Actions')!.items;
    expect(skillItems.filter((i) => i.label === 'Flamethrower')).toHaveLength(1);
    expect(groups.find((g) => g.title.startsWith('Uploaded'))).toBeUndefined();

    expect(findIconReferencesInDatabase(db, cleanUrl)).toEqual([
      {
        collection: 'skills',
        id: 'sk_flamethrower',
        name: 'Flamethrower',
        field: 'Icon',
      },
    ]);
  });

  it('honors manual assetFolders overrides in buildHeroFolderAssetGallery', () => {
    const db = makeMinimalDb();
    const mysteryUrl =
      'https://demo.supabase.co/storage/v1/object/public/fma-assets/elements/mystery-buff.webp';
    const overgrowUrl =
      'https://demo.supabase.co/storage/v1/object/public/fma-assets/skills/overgrow.webp';
    db.assetFolders = {
      [getAssetFolderKey(mysteryUrl)]: 'hero:h_char',
      [getAssetFolderKey(overgrowUrl)]: 'shared',
    };

    const folders = buildHeroFolderAssetGallery(db, emptyGallery(), undefined);
    const charFolder = folders.find((f) => f.heroId === 'h_char')!;
    const bulbaFolder = folders.find((f) => f.heroId === 'h_bulba')!;
    const sharedFolder = folders.find((f) => f.kind === 'shared')!;

    expect(charFolder.items.map((i) => i.label)).toContain('Mystery Buff');
    expect(bulbaFolder.items.map((i) => i.label)).not.toContain('Overgrow');
    expect(sharedFolder.items.map((i) => i.label)).toContain('Overgrow');
  });

  it('remaps icon URLs across the DB while preserving #fx= fragments and migrating assetFolders keys', () => {
    const db = makeMinimalDb();
    const oldUrl =
      'https://demo.supabase.co/storage/v1/object/public/fma-assets/characters/ivysaur.webp';
    const newUrl =
      'https://demo.supabase.co/storage/v1/object/public/fma-assets/characters/ivysaur-hd.webp?v=999';
    db.assetFolders = {
      [getAssetFolderKey(oldUrl)]: 'hero:h_bulba',
    };

    const { nextDb, replacedCount } = remapIconUrlInDatabase(db, oldUrl, newUrl);
    expect(replacedCount).toBe(1);
    expect(nextDb.heroes[0].progression![0].icon).toBe(`${newUrl}#fx=z:1.2`);
    expect(nextDb.assetFolders?.[getAssetFolderKey(oldUrl)]).toBeUndefined();
    expect(nextDb.assetFolders?.[getAssetFolderKey(newUrl)]).toBe('hero:h_bulba');
  });

  it('formats storage sizes and computes cloud storage usage and remaining quota', () => {
    expect(formatStorageBytes(0)).toBe('0 B');
    expect(formatStorageBytes(512)).toBe('512 B');
    expect(formatStorageBytes(150 * 1024)).toBe('150 KB');
    expect(formatStorageBytes(2.5 * 1024 * 1024)).toBe('2.50 MB');
    expect(formatStorageBytes(1024 * 1024 * 1024)).toBe('1.00 GB');

    const empty = summarizeCloudStorageUsage(undefined, 1000);
    expect(empty).toEqual({
      fileCount: 0,
      usedBytes: 0,
      remainingBytes: 1000,
      quotaBytes: 1000,
      percentUsed: 0,
    });

    const groups: AssetGalleryGroups = {
      characters: [
        { label: 'A', path: 'https://demo.supabase.co/a.webp', storagePath: 'characters/a.webp', sizeBytes: 300 },
        { label: 'A dup', path: 'https://demo.supabase.co/a.webp?v=2', storagePath: 'characters/a.webp', sizeBytes: 300 },
      ],
      skills: [
        { label: 'B', path: 'https://demo.supabase.co/b.webp', storagePath: 'skills/b.webp', sizeBytes: 200 },
      ],
      elements: [],
      universes: [],
    };
    const usage = summarizeCloudStorageUsage(groups, 1000);
    expect(usage.fileCount).toBe(2);
    expect(usage.usedBytes).toBe(500);
    expect(usage.remainingBytes).toBe(500);
    expect(usage.percentUsed).toBeCloseTo(50, 6);

    const overQuota = summarizeCloudStorageUsage(groups, 400);
    expect(overQuota.remainingBytes).toBe(0);
    expect(overQuota.percentUsed).toBe(100);
  });

  it('retargets deleted cloud URLs to Empty without #fx=, removes folder overrides, and never resurrects deleted URLs', () => {
    const db = makeMinimalDb();
    const ivysaurUrl =
      'https://demo.supabase.co/storage/v1/object/public/fma-assets/characters/ivysaur.webp';
    db.assetFolders = {
      [getAssetFolderKey(ivysaurUrl)]: 'hero:h_bulba',
    };

    const { nextDb, replacedCount } = remapIconUrlInDatabase(db, ivysaurUrl, EMPTY_ICON_PATH, {
      preserveFragment: false,
      deleteFolderOverride: true,
    });
    expect(replacedCount).toBe(1);
    expect(nextDb.heroes[0].progression![0].icon).toBe(EMPTY_ICON_PATH);
    expect(nextDb.assetFolders?.[getAssetFolderKey(ivysaurUrl)]).toBeUndefined();

    // When cloudAssets is provided, a deleted Supabase URL still present in db must NOT reappear in Gallery,
    // and Empty.png itself must never appear as a gallery tile.
    const groups = buildDynamicAssetGallery(db, emptyGallery(), {
      characters: [
        {
          label: 'Bulbasaur',
          path: 'https://demo.supabase.co/storage/v1/object/public/fma-assets/characters/bulbasaur.webp',
          source: 'cloud',
          storagePath: 'characters/bulbasaur.webp',
        },
      ],
      skills: [],
      elements: [],
      universes: [],
    });
    const allPaths = groups.flatMap((g) => g.items.map((i) => i.path));
    expect(allPaths).not.toContain(ivysaurUrl);
    expect(allPaths.some((p) => p.toLowerCase().includes('empty.png'))).toBe(false);
  });
});
