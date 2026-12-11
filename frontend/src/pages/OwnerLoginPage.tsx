import { Link, useNavigate } from "react-router-dom";
import { AuthLayout } from "../components/AuthLayout";
import { LoginForm } from "../components/LoginForm";
import { useAuth } from "../context/AuthContext";

export function OwnerLoginPage() {
  const { loginOwner } = useAuth();
  const navigate = useNavigate();

  return (
    <AuthLayout variant="owner">
      <LoginForm
        title="Owner sign in"
        sub="Manage your sites, devices and payments."
        rejectedMessage="That email and password don't match an active owner account."
        onLogin={async (email, password) => {
          await loginOwner(email, password);
          navigate("/owner");
        }}
        footer={
          <>
            <p>
              New here?{" "}
              <Link to="/signup/owner" className="font-medium text-link hover:underline">
                Create an account
              </Link>
            </p>
            <p className="text-sm">
              Operator?{" "}
              <Link to="/login/operator" className="font-medium text-link hover:underline">
                Sign in here
              </Link>
            </p>
          </>
        }
      />
    </AuthLayout>
  );
}
