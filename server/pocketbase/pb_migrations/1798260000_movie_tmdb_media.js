/// <reference path="../pb_data/types.d.ts" />

// Only store references and small, protected portraits. Video streams stay
// on their original platforms. Existing clients can ignore both fields.
migrate((app) => {
  const movies = app.findCollectionByNameOrId('movies');
  if (!movies.fields.getByName('tmdbMedia')) {
    movies.fields.add(new JSONField({ name: 'tmdbMedia', maxSize: 65536 }));
  }
  if (!movies.fields.getByName('tmdbProfiles')) {
    movies.fields.add(new FileField({
      name: 'tmdbProfiles', maxSelect: 24, maxSize: 256 * 1024,
      protected: true, mimeTypes: ['image/jpeg', 'image/webp', 'image/png'],
    }));
  }
  app.save(movies);
}, () => {
  // Keep media on downgrade, as with tmdbBackdrop.
});
