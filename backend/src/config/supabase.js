const { createClient } = require('@supabase/supabase-js');
const { envConfig } = require('../config/env');

const supabase =
  envConfig.supabaseUrl && envConfig.supabaseServiceRoleKey
    ? createClient(envConfig.supabaseUrl, envConfig.supabaseServiceRoleKey)
    : null;

module.exports = { supabase };
