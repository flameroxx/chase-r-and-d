ENV["RAILS_ENV"] ||= "test"
abort "Use o ambiente de teste isolado." unless ENV["RAILS_ENV"] == "test"
abort "Remova as URLs de outros bancos." if ENV["DATABASE_URL"] || ENV["PRIMARY_DATABASE_URL"]
require_relative "../config/environment"
abort "Banco de teste inválido." unless ActiveRecord::Base.connection_db_config.database == "chase_rd_test"
require "rails/test_help"

class ActionDispatch::IntegrationTest
  include Devise::Test::IntegrationHelpers

  def new_user(supplier: nil)
    User.create!(email: "#{SecureRandom.hex(6)}@example.invalid",
      password: SecureRandom.hex(20), admin: supplier.nil?, supplier: supplier)
  end

  def create_item(supplier, name: "Modelo teste")
    post "/api/products", params: { supplier_id: supplier.public_id, name: name }, as: :json
    assert_response :created
    Product.find_by!(public_id: response.parsed_body.fetch("id"))
  end

  def change_field(item, field, value, version: 0, order: "")
    post "/api/products/#{item.public_id}/fields/#{field}",
      params: { value: value, orderNumber: order },
      headers: { "X-Field-Version" => version.to_s, "X-Order-Number" => order }, as: :json
  end
end
