class Drop < ApplicationRecord
  include PublicIdentifier
  has_many :drop_accesses
  has_many :suppliers, through: :drop_accesses
end
