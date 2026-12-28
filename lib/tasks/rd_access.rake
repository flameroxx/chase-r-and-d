namespace :rd do
  desc "Ativa o primeiro gerenciador em uma conta interna já verificada"
  task bootstrap_manager: :environment do
    User.transaction do
      staff = User.where(admin: true).order(:id).lock.to_a
      abort "Gerenciador já configurado" if staff.any?(&:manager?)
      owner = staff.find { |u| u.enabled? && u.email == ENV.fetch("RD_MANAGER_EMAIL").strip.downcase }
      abort "Confira a conta interna ativa" unless owner
      owner.update!(manager: true)
    end
  end

  desc "Atualiza apenas as cores de Drops identificados no arquivo privado"
  task update_palette: :environment do
    rows = JSON.parse(File.read(ENV.fetch("RD_PALETTE_FILE")))
    Drop.transaction do
      rows.each do |item|
        row = Drop.lock.find_by!(public_id: item.fetch("id"))
        data = row.payload
        changes = item.fetch("changes").slice("name", "colorName", "pantone", "hex")
        next if changes.all? { |k, v| data[k] == v }
        raise "Confira o Drop" unless data["name"] == item.fetch("previous") && data["month"] == item.fetch("month") && row.version == item.fetch("version")
        row.update!(payload: Portal::Launch.drop(data.merge(changes)), version: row.version + 1)
      end
    end
  end
end
