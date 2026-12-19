/// <reference path="../pb_data/types.d.ts" />

// Keep existing desktop records and access rules intact. Both images use
// protected PocketBase files, just like the poster.
migrate((app) => {
  const movies = app.findCollectionByNameOrId('movies');
  for (const name of ['tmdbBackdrop', 'customBackdrop']) {
    if (!movies.fields.getByName(name)) movies.fields.add(new FileField({
      name, protected: true, maxSelect: 1, maxSize: 20 * 1024 * 1024,
      mimeTypes: ['image/jpeg', 'image/png', 'image/webp'],
    }));
  }
  if (!movies.fields.getByName('tmdbId')) movies.fields.add(new NumberField({ name: 'tmdbId', min: 0 }));
  if (!movies.fields.getByName('tmdbType')) movies.fields.add(new TextField({ name: 'tmdbType', max: 8 }));
  if (!movies.fields.getByName('fallbackShot')) movies.fields.add(new TextField({ name: 'fallbackShot', max: 15 }));
  if (!movies.fields.getByName('pinned')) movies.fields.add(new BoolField({ name: 'pinned' }));
  app.save(movies);
}, (app) => {
  // A downgrade must leave existing uploaded images available.
});
