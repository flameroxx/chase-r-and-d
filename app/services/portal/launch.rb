module Portal
  module Launch
    OPTIONS = {
      "receipt" => ["Não Recebido", "Na Logística", "Recebido"],
      "site" => ["Não Recebido", "Na Logística", "Recebido"],
      "distribution" => ["Em distribuição", "Distribuído"],
      "studio" => ["Pendente", "Feito"],
      "girl" => ["Enviado (aguardando recebimento)", "Feito"]
    }.freeze
    DATES = %w[purchase photo shoot media expected actual logistics siteArrival stores launch].freeze

    module_function

    def plan(input)
      reject_unless_hash(input)
      states, dates, completed = %w[statuses dates completed].map do |key|
        reject_unless_hash(input.fetch(key, {}))
      end
      statuses = OPTIONS.to_h do |key, options|
        value = states.fetch(key, "")
        raise Error unless value == "" || options.include?(value)
        [key, value]
      end
      if statuses["distribution"].present? && statuses["receipt"] != "Recebido"
        raise Error, "Confirme o recebimento antes de registrar a distribuição."
      end
      {
        "influencer" => text(input, "influencer", 1500), "statuses" => statuses,
        "dates" => DATES.to_h { |k| [k, Fields.date(dates.fetch(k, ""))] },
        "completed" => DATES.to_h { |k| [k, completed[k] == true] }
      }
    end

    def drop(input)
      data = plan(input)
      %w[name pantone colorName month hex].each { |key| data[key] = text(input, key, 160) }
      raise Error if data["name"].blank? || !/\A#[a-f0-9]{6}\z/i.match?(data["hex"])
      raise Error unless /\A(?:\d{4}-(?:0[1-9]|1[0-2]))?\z/.match?(data["month"])
      rows = input["products"]
      raise Error unless rows.is_a?(Array) && rows.length <= 500
      names = Set.new
      data["products"] = rows.map do |row|
        reject_unless_hash(row)
        name = text(row, "name", 200)
        raise Error if name.blank? || !names.add?(name.downcase)
        result = { "name" => name, "selected" => row["selected"] == true }
        if row["photo"].present?
          photo = text(row, "photo", 80_000)
          raise Error unless %r{\Adata:image/jpeg;base64,[A-Za-z0-9+/]+=*\z}.match?(photo)
          result["photo"] = photo
        end
        result
      end
      data
    end

    def text(data, key, max)
      value = data.fetch(key, "")
      raise Error unless value.is_a?(String) && value.length <= max
      value.strip
    end

    def reject_unless_hash(data)
      raise Error unless data.is_a?(Hash)
      data
    end
  end
end
