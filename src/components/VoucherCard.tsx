import { Card, CardContent, CardFooter, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ShoppingCart } from "lucide-react";
import { ComponentBrand, ComponentCategory } from "@/lib/brandAdapter";
import { CartItem } from "@/types/cart";

const gradients = [
  "from-purple-500 to-pink-500",
  "from-blue-500 to-cyan-500",
  "from-green-500 to-emerald-500",
  "from-orange-500 to-red-500",
  "from-indigo-500 to-purple-500",
  "from-pink-500 to-rose-500",
  "from-teal-500 to-green-500",
  "from-yellow-500 to-orange-500",
];

const getGradientForBrand = (brandName: string) => {
  const index = brandName.charCodeAt(0) % gradients.length;
  return gradients[index];
};

interface VoucherCardProps {
  brand: ComponentBrand;
  category?: ComponentCategory;
  onAddToCart: (item: CartItem) => void;
  onClick: () => void;
}

const VoucherCard = ({ brand, category, onAddToCart, onClick }: VoucherCardProps) => {
  const handleQuickAdd = (e: React.MouseEvent, denomination: number) => {
    e.stopPropagation(); // Prevent card click
    
    const cartItem: CartItem = {
      id: `${brand.id}-${denomination}-${Date.now()}`,
      brandId: brand.id,
      brandName: brand.name,
      brandSlug: brand.slug,
      category: category?.name || 'Uncategorized',
      denomination,
      discount: brand.discount_percentage || 0,
      logoUrl: brand.logo_url,
      description: brand.description,
    };
    
    onAddToCart(cartItem);
  };

  return (
    <Card 
      className="group hover:shadow-xl transition-all duration-300 cursor-pointer overflow-hidden"
      onClick={onClick}
    >
      <CardHeader className="p-0">
        <div className="aspect-video flex items-center justify-center overflow-hidden relative">
          {brand.logo_url ? (
            <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-muted/50 to-muted p-8">
              <img 
                src={brand.logo_url} 
                alt={brand.name}
                className="w-full h-full object-contain group-hover:scale-110 transition-transform duration-300"
              />
            </div>
          ) : (
            <div className={`w-full h-full flex items-center justify-center bg-gradient-to-br ${getGradientForBrand(brand.name)} text-white`}>
              <span className="text-6xl font-bold drop-shadow-2xl group-hover:scale-110 transition-transform duration-300">
                {brand.name.charAt(0).toUpperCase()}
              </span>
            </div>
          )}
          
          {brand.discount_percentage > 0 && (
            <Badge className="absolute top-3 right-3 bg-accent text-white">
              {brand.discount_percentage}% OFF
            </Badge>
          )}
          
          {brand.is_featured && (
            <Badge className="absolute top-3 left-3 bg-primary">
              Featured
            </Badge>
          )}
        </div>
      </CardHeader>

      <CardContent className="p-4">
        <div className="mb-2">
          <Badge variant="secondary" className="text-xs">
            {category?.name || 'Uncategorized'}
          </Badge>
        </div>
        
        <h3 className="font-bold text-lg mb-2 group-hover:text-primary transition-colors">
          {brand.name}
        </h3>
        
        <p className="text-sm text-muted-foreground line-clamp-2 mb-3">
          {brand.description || 'Exclusive gift vouchers available'}
        </p>
        
        <div className="flex items-center justify-between text-sm">
          <span className="text-muted-foreground">Available denominations</span>
          <span className="font-semibold">Multiple</span>
        </div>
      </CardContent>

      <CardFooter className="p-4 pt-0 flex gap-2">
        <Button 
          variant="outline" 
          className="flex-1"
          onClick={(e) => {
            e.stopPropagation();
            onClick();
          }}
        >
          View Details
        </Button>
        <Button 
          className="flex-1"
          onClick={(e) => handleQuickAdd(e, 500)}
        >
          <ShoppingCart className="mr-2 h-4 w-4" />
          Quick Add
        </Button>
      </CardFooter>
    </Card>
  );
};

export default VoucherCard;