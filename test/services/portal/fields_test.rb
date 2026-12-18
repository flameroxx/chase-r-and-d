require "test_helper"

class PortalFieldsTest < ActiveSupport::TestCase
  test "arredonda o valor de venda em centavos sem ponto flutuante" do
    assert_equal "10.01", Portal::Fields.format_amount(BigDecimal("10.005"))
    assert_equal "0.30", Portal::Fields.format_amount(BigDecimal("0.1") * 3)
  end

  test "normaliza parcelas e rejeita pagamento além do total" do
    data = { "total" => "15", "first" => "5.1", "second" => "9.9" }
    assert_equal "15.00", JSON.parse(Portal::Fields.payment(data))["paid"]
    assert_raises(Portal::Error) { Portal::Fields.payment(data.merge("total" => "14.99")) }
  end

  test "valida datas, classificação, pilotos e tamanho do pedido" do
    assert_equal "2028-02-29", Portal::Fields.date("2028-02-29")
    { "launch" => "2027-02-29", "factor" => "-1", "status" => "Outro",
      "pilotCount" => "4", "orderNumber" => "a" * 101, "cost" => "1.001" }.each do |key, value|
      assert_raises(Portal::Error) { Portal::Fields.normalize(key, value) }
    end
  end

  test "bloqueia distribuição antes do recebimento" do
    data = { "statuses" => { "distribution" => "Distribuído" } }
    assert_raises(Portal::Error) { Portal::Launch.plan(data) }
    data["statuses"]["receipt"] = "Recebido"
    assert_equal "Distribuído", Portal::Launch.plan(data).dig("statuses", "distribution")
  end

  test "rejeita modelos repetidos e cores inválidas" do
    data = { "name" => "Demo", "hex" => "#334455", "products" => [{ "name" => "A" }, { "name" => "a" }] }
    assert_raises(Portal::Error) { Portal::Launch.drop(data) }
    assert_raises(Portal::Error) { Portal::Launch.drop(data.merge("products" => [], "hex" => "azul")) }
  end
end
