require "test_helper"
require_relative "../../lib/rd_redis_tls"

class RdRedisTlsTest < ActiveSupport::TestCase
  test "exige conexão TLS e certificado exato mesmo se a cadeia for válida" do
    samples = OpenSSL::X509::Certificate.load_file(Rails.root.join("config/rd-rds-us-east-1.crt").to_s)
    leaf, other = samples.first(2)
    params = RdRedisTls.parameters(Base64.strict_encode64(leaf.to_der))
    assert_equal OpenSSL::SSL::VERIFY_PEER, params[:verify_mode]
    assert_equal OpenSSL::SSL::TLS1_2_VERSION, params[:min_version]
    check = params.fetch(:verify_callback)
    context = Struct.new(:current_cert, :error_depth)
    assert check.call(true, context.new(other, 1))
    assert_not check.call(false, context.new(other, 1))
    assert check.call(true, context.new(leaf, 0))
    assert_not check.call(true, context.new(other, 0))
    assert_not check.call(false, context.new(leaf, 0))
  end

  test "recusa identidade TLS ausente ou malformada" do
    assert_raises(ArgumentError) { RdRedisTls.parameters("!") }
    assert_raises(OpenSSL::X509::CertificateError) { RdRedisTls.parameters("") }
  end
end
