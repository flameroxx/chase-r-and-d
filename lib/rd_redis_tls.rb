require "base64"
require "openssl"

module RdRedisTls
  # Heroku KVS presents an internal service name on a shared external host.
  # Trust only the exact provisioned leaf, never other certificates from its CA.
  def self.parameters(encoded)
    der = Base64.strict_decode64(encoded)
    leaf = OpenSSL::X509::Certificate.new(der)
    raise ArgumentError, "Certificado Redis inválido" unless leaf.to_der == der

    store = OpenSSL::X509::Store.new
    store.flags = OpenSSL::X509::V_FLAG_PARTIAL_CHAIN
    store.add_cert(leaf)
    {
      min_version: OpenSSL::SSL::TLS1_2_VERSION,
      cert_store: store,
      verify_mode: OpenSSL::SSL::VERIFY_PEER,
      # The complete DER identity replaces the public DNS name for this pin.
      verify_hostname: false,
      verify_callback: lambda do |valid, context|
        valid && (context.error_depth.positive? || context.current_cert.to_der == der)
      end
    }
  end
end
