-- Gry liczą się do celu dnia. Dni sprzed tej zmiany, w których karty i trafienia
-- w grach razem wystarczyły na cel, dostają zaliczenie wstecz. Nic nie jest
-- odbierane: goal_met zmienia się tylko z 0 na 1.
INSERT INTO daily_stats (user_id, date, reviews_count, new_count, correct_count, time_spent_s, goal_met)
SELECT g.user_id, g.date, 0, 0, 0, 0, 1
  FROM (SELECT user_id, date, sum(max(correct - wrong, 0)) AS hits FROM game_rounds GROUP BY user_id, date) g
  LEFT JOIN daily_stats d ON d.user_id = g.user_id AND d.date = g.date
  LEFT JOIN user_settings s ON s.user_id = g.user_id
 WHERE coalesce(d.reviews_count, 0) + g.hits >= coalesce(s.daily_goal, 25)
ON CONFLICT (user_id, date) DO UPDATE SET goal_met = 1;
