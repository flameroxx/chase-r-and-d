Devise.setup do |config|
  require "devise/orm/active_record"
  config.authentication_keys = [:email]
  config.case_insensitive_keys = [:email]
  config.strip_whitespace_keys = [:email]
  config.password_length = 12..72
  config.stretches = Rails.env.test? ? 1 : 12
  config.timeout_in = 8.hours
  config.sign_out_via = :post
  config.navigational_formats = [:html]
  config.http_authenticatable = false
  config.paranoid = true
end
