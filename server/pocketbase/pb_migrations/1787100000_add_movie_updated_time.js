/// <reference path="../pb_data/types.d.ts" />

const MOVIE_UPDATED_FIELD_ID = 'autodate3281734266';

migrate((app) => {
  const movies = app.findCollectionByNameOrId('movies');
  if (movies.fields.getByName('updated')) return;

  movies.fields.add(new AutodateField({
    id: MOVIE_UPDATED_FIELD_ID,
    name: 'updated',
    onCreate: true,
    onUpdate: true,
  }));
  app.save(movies);
}, (app) => {
  const movies = app.findCollectionByNameOrId('movies');
  if (movies.fields.getByName('updated')?.id !== MOVIE_UPDATED_FIELD_ID) return;

  movies.fields.removeByName('updated');
  app.save(movies);
});
