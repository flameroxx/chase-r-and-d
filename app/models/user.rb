class User < ApplicationRecord
  devise :database_authenticatable, :validatable, :timeoutable
  belongs_to :supplier, optional: true
  validates :supplier, presence: true, unless: :admin?
  validates :supplier, absence: true, if: :admin?
  validate :password_bytes

  def active_for_authentication?
    super && enabled?
  end

  def visible_products
    admin? ? Product.all : supplier.products
  end

  def visible_drops
    admin? ? Drop.all : supplier.drops
  end

  private

  def password_bytes
    errors.add(:password, :invalid) if password && password.bytesize > 72
  end
end
