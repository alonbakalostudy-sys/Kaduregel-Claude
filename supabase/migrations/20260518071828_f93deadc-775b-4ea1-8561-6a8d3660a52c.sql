ALTER TABLE public.player_ratings
  ALTER COLUMN rating TYPE numeric(2,1) USING rating::numeric(2,1);

-- enforce 0.5 steps between 0.5 and 5
ALTER TABLE public.player_ratings
  DROP CONSTRAINT IF EXISTS player_ratings_rating_check;

ALTER TABLE public.player_ratings
  ADD CONSTRAINT player_ratings_rating_check
  CHECK (rating >= 0.5 AND rating <= 5 AND (rating * 2) = floor(rating * 2));