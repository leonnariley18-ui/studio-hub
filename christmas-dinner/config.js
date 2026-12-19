// Christmas Dinner Planner — Supabase connection config.
// Same Supabase project as the rest of the repo, isolated to its own
// xmas_dinner schema (see supabase-schema.sql and /SUPABASE_MULTI_APP.md).
// The anon key is safe to expose client-side; access is controlled by
// Row Level Security policies scoped to this schema.
window.XMAS_DINNER_CONFIG = {
  supabaseUrl: 'https://pukzhmhevjbfwvhjzppr.supabase.co',
  supabaseAnonKey: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InB1a3pobWhldmpiZnd2aGp6cHByIiwicm9sZSI6ImFub24iLCJpYXQiOjE3Nzc3NjUzNTYsImV4cCI6MjA5MzM0MTM1Nn0.-Jl1tv-xeOTwv6cd-OgF-ovooLfYyzoaA2c7Seax3Zo',
  schema: 'xmas_dinner'
};
