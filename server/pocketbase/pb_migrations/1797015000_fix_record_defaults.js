/// <reference path="../pb_data/types.d.ts" />

migrate((app) => {
  for (const name of ['diary_entries', 'watch_records', 'screenshots']) {
    const collection = app.findCollectionByNameOrId(name);
    let changed = false;
    if (!collection.fields.getByName('created')) {
      collection.fields.add(new AutodateField({ name: 'created', onCreate: true }));
      changed = true;
    }
    if (name === 'watch_records') {
      collection.fields.getByName('rating').required = false;
      changed = true;
    }
    if (changed) app.save(collection);
  }

  const codes = app.findCollectionByNameOrId('email_verification_codes');
  codes.fields.add(new BoolField({ name: 'consumed' }));
  app.save(codes);
});
