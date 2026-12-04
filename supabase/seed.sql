-- Optional seed: the four launch categories only. No invented products,
-- prices or stock. Add real products from /admin/products.
insert into public.categories (slug, name, tagline, description, motif, sort_order, is_featured) values
 ('designer-blouses','Designer Blouses','Saree-paired silhouettes & sculpted necklines','Tailored designer blouses crafted to complement handloom, silk, and festive sarees with balanced drape and refined back detailing.','blouse',1,true),
 ('embroidery-designs','Embroidery Designs','Fine needlework & heirloom thread accents','Intricate embroidery layouts combining delicate floral vines, zari-inspired motifs, and subtle bead or thread textures.','embroidery',2,true),
 ('traditional-wear','Traditional Wear','Heritage silhouettes, tailored with care','Traditional ensembles stitched with attention to fit, fall and finishing.','traditional',3,true),
 ('custom-outfits','Custom Outfits','Personalised Sewing Lab creations','Bespoke dresses and made-to-measure women''s outfits patterned individually around your measurements, fabric choice, and occasion.','custom',4,true)
on conflict (slug) do nothing;
