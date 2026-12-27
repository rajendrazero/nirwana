CREATE TABLE IF NOT EXISTS deleted_actors (
  actor_ref uuid PRIMARY KEY,
  deleted_at timestamptz NOT NULL DEFAULT now(),
  state varchar(10) NOT NULL DEFAULT 'pending'
    CHECK (state IN ('pending', 'completed', 'cancelled')),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS deleted_actors_state_idx
  ON deleted_actors (state, deleted_at)
  WHERE state <> 'cancelled';
