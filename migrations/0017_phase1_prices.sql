-- New prices and longer time online. Data only; safe to re-run.
-- Template packages: Standard pays 299 (was 499), Premium 699 (was 999). Time online in the inclusions: Standard 60 days -> 6 months, Premium 6 months -> 12 months. Custom packages and packages without a tier are left alone.
UPDATE products_designs SET packages = (SELECT json_group_array(CASE WHEN json_extract(p.value, '$.kind') = 'template' AND json_extract(p.value, '$.tier') IN ('standard', 'premium') THEN json_set(json(p.value),
  '$.priceCentavos', CASE json_extract(p.value, '$.tier') WHEN 'premium' THEN 69900 ELSE 29900 END,
  '$.listPriceCentavos', CASE json_extract(p.value, '$.tier') WHEN 'premium' THEN 99900 ELSE 49900 END,
  '$.inclusions', json((SELECT json_group_array(CASE WHEN json_extract(p.value, '$.tier') = 'standard' AND i.value = 'Online until 60 days after the event' THEN 'Online until 6 months after the event' WHEN json_extract(p.value, '$.tier') = 'premium' AND i.value = 'Online until 6 months after the event' THEN 'Online until 12 months after the event' ELSE i.value END) FROM json_each(json_extract(p.value, '$.inclusions')) i)))
  ELSE json(p.value) END) FROM json_each(products_designs.packages) p) WHERE json_valid(packages) AND packages LIKE '[%';

-- The design's own price is its cheapest template package.
UPDATE products_designs SET price_centavos = (SELECT MIN(json_extract(p.value, '$.priceCentavos')) FROM json_each(products_designs.packages) p WHERE json_extract(p.value, '$.kind') = 'template') WHERE json_valid(packages) AND packages LIKE '[%' AND EXISTS (SELECT 1 FROM json_each(products_designs.packages) p WHERE json_extract(p.value, '$.kind') = 'template');

-- The owner's FAQ answer about time online, only while it is still the exact old text.
UPDATE faqs SET answer = 'Standard invitations stay online until 6 months after your event, and Premium invitations until 12 months after.' WHERE id = 'inv-5' AND answer = 'Until 60 days after your event.';
