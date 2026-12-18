module PublicIdentifier
  extend ActiveSupport::Concern

  included do
    before_validation(on: :create) { self.public_id ||= SecureRandom.uuid }
    validates :public_id, format: { with: /\A[a-zA-Z0-9_-]{1,120}\z/ }
  end
end
