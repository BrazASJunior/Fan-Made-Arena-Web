import { describe, expect, it } from 'vitest';
import { createSeedDatabase } from '../../data/seedDatabase';
import { buildDynamicAssetGallery, type AssetGalleryGroups } from '../../utils/assets';
import {
  isSupabaseStorageUrl,
  sanitizeStorageFileName,
  SUPABASE_ASSETS_BUCKET,
  SUPABASE_SCHEMA_SQL,
} from '../supabaseAdapter';

describe('Supabase Storage Assets & Cloud Gallery', () => {
  it('includes idempotent fma-assets bucket creation and storage.objects policies in SUPABASE_SCHEMA_SQL', () => {
    expect(SUPABASE_SCHEMA_SQL).toContain('public.fma_entities');
    expect(SUPABASE_SCHEMA_SQL).toContain(`'${SUPABASE_ASSETS_BUCKET}'`);
    expect(SUPABASE_SCHEMA_SQL).toContain('insert into storage.buckets');
    expect(SUPABASE_SCHEMA_SQL).toContain('Public read fma-assets');
    expect(SUPABASE_SCHEMA_SQL).toContain('Allow upload fma-assets');
  });

  it('sanitizes filenames and recognizes hosted Supabase Storage URLs', () => {
    expect(sanitizeStorageFileName('Pokémon Trainer Red!.PNG')).toBe('pokemon-trainer-red');
    expect(sanitizeStorageFileName('ABAT Biomass Harvester.jpg')).toBe('abat-biomass-harvester');
    expect(sanitizeStorageFileName('   ')).toMatch(/^asset-\d+$/);

    expect(
      isSupabaseStorageUrl(
        'https://exampleprojectref.supabase.co/storage/v1/object/public/fma-assets/characters/bulbasaur.webp'
      )
    ).toBe(true);
    expect(isSupabaseStorageUrl('./assets/images/characters/Bulbasaur.jpeg')).toBe(false);
    expect(isSupabaseStorageUrl('data:image/webp;base64,AAAA')).toBe(false);
  });

  it('merges live cloud storage assets into categorized folders without duplicating them into Uploaded & Custom', () => {
    const db = createSeedDatabase();
    const cloudUrl =
      'https://exampleprojectref.supabase.co/storage/v1/object/public/fma-assets/characters/bulbasaur.webp';
    const customOnlyUrl = 'https://example.com/custom-portrait.png';

    const bulba = db.heroes.find((h) => h.id === 'hero_bulbasaur')!;
    bulba.icon = cloudUrl;
    const charm = db.heroes.find((h) => h.id === 'hero_charmander')!;
    charm.icon = customOnlyUrl;

    const emptyLocal: AssetGalleryGroups = {
      characters: [],
      skills: [],
      elements: [],
      universes: [],
    };
    const cloud: AssetGalleryGroups = {
      characters: [{ label: 'Bulbasaur', path: cloudUrl }],
      skills: [],
      elements: [],
      universes: [],
    };

    const groups = buildDynamicAssetGallery(db, emptyLocal, cloud);
    const charGroup = groups.find((g) => g.title === 'Characters');
    const customGroup = groups.find((g) => g.title === 'Uploaded & Custom (In Database)');

    expect(charGroup?.items.some((i) => i.path === cloudUrl)).toBe(true);
    expect(customGroup?.items.some((i) => i.path === cloudUrl)).toBe(false);
    expect(customGroup?.items.some((i) => i.path === customOnlyUrl)).toBe(true);
  });
});
